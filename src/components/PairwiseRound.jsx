import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Check, ChevronDown, ChevronUp, SkipForward, Loader2, Undo2 } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import PlayerChips from './game/PlayerChips';
import LobbyCard3D from './LobbyCard3D';
import TasteFingerprint from './TasteFingerprint';
import { useLanguage } from '../context/language';
import { quietButton, secondaryButton, tagChip, mutedText } from './ui';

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

// Computes a transparent, human-readable micro-telemetry label explaining what axis
// the active-learning engine is currently splitting between Film A and Film B.
function computePairContrast(filmA, filmB, stage) {
  if (!filmA || !filmB) return null;
  if (stage === 'fine') {
    const gA = filmA.genres?.[0];
    const gB = filmB.genres?.[0];
    if (gA && gB && gA !== gB) return `${gA} vs ${gB}`;
    if (filmA.year && filmB.year && Math.abs(filmA.year - filmB.year) >= 12) {
      return `${filmA.year} vs ${filmB.year}`;
    }
    return 'Close Boundary';
  }
  const gA = filmA.genres?.[0];
  const gB = filmB.genres?.[0];
  if (gA && gB && gA !== gB) return `${gA} vs ${gB}`;
  if (filmA.year && filmB.year && Math.abs(filmA.year - filmB.year) >= 20) {
    return `${filmA.year} vs ${filmB.year}`;
  }
  if (filmA.runtime && filmB.runtime && Math.abs(filmA.runtime - filmB.runtime) >= 30) {
    return `${filmA.runtime}m vs ${filmB.runtime}m`;
  }
  return null;
}

function PosterImage({ src, alt }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-[#EAE3D6] dark:bg-[#24201C] motion-reduce:animate-none"
        />
      )}
      <img
        src={src}
        alt={alt}
        onLoad={() => setLoaded(true)}
        className={`h-full w-full object-cover transition-all duration-500 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        loading="eager"
      />
    </>
  );
}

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
                ? 'w-7 bg-tungsten'
                : completed
                  ? 'w-2.5 bg-stone-900/80 dark:bg-stone-100/85'
                  : 'w-2.5 bg-stone-300 dark:bg-stone-700'
            }`}
          />
        );
      })}
    </div>
  );
}

function FilmCard({
  film,
  side,
  shortcut,
  disabled,
  chosen,
  receding,
  reduced,
  onChoose,
  onHoverChange,
  t,
}) {
  const [expanded, setExpanded] = useState(false);
  const tags = [...(film.genres || []).slice(0, 2), ...(film.keywords || []).slice(0, 2)].slice(0, 3);
  const providers = [...(film.providers?.flatrate || []), ...(film.providers?.free || [])].slice(0, 2);
  const foreignLang =
    film.language && film.language !== 'en'
      ? LANG_LABELS[film.language.toLowerCase()] || film.language.toUpperCase()
      : null;
  const hasMoreDetails =
    Boolean(film.overview && film.overview !== film.toneHook) || (film.cast?.length ?? 0) > 0;

  return (
    <LobbyCard3D
      disabled={disabled || chosen || receding}
      maxTilt={4.2}
      className="flex w-full rounded-2xl"
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, x: side === 'left' ? -14 : 14, scale: 0.98 }}
        animate={
          reduced
            ? { opacity: receding ? 0.45 : 1 }
            : chosen
              ? { opacity: 1, x: 0, scale: 1.015 }
              : receding
                ? { opacity: 0.42, x: side === 'left' ? -8 : 8, scale: 0.95 }
                : { opacity: 1, x: 0, scale: 1 }
        }
        exit={
          reduced
            ? undefined
            : { opacity: 0, y: chosen ? -10 : 8, scale: chosen ? 1.02 : 0.95 }
        }
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        onMouseEnter={() => onHoverChange?.({ poster: film.posterUrl || null, side })}
        onMouseLeave={() => onHoverChange?.(null)}
        className={`group relative flex w-full flex-col rounded-2xl programme-card film-gate transition-shadow duration-200 ${
          chosen
            ? 'ring-2 ring-[#B86426] dark:ring-[#E59A4D]'
            : 'hover:border-stone-400 dark:hover:border-stone-600'
        }`}
      >
      <button
        type="button"
        disabled={disabled}
        onClick={onChoose}
        className="flex flex-1 flex-col p-2.5 sm:p-5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 rounded-2xl disabled:opacity-70 cursor-pointer"
      >
        <div className="flex flex-col gap-2.5 sm:gap-4 w-full">
          {/* Poster: 100% pure, unobstructed cinema print */}
          <div className="relative w-full aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift">
            {film.posterUrl ? (
              <PosterImage key={film.id} src={film.posterUrl} alt={`${film.title} poster`} />
            ) : (
              <div className="grid h-full w-full place-items-center p-3 text-center font-serif text-base sm:text-lg text-stone-600 dark:text-stone-400">
                {film.title}
              </div>
            )}

            {/* Desktop keyboard shortcut keycap */}
            <span
              aria-hidden="true"
              className="hidden sm:inline-flex absolute right-2.5 top-2.5 items-center justify-center rounded-md bg-stone-950/75 px-2 py-0.5 text-xs font-medium text-stone-50 backdrop-blur-xs dark:bg-stone-100/90 dark:text-stone-900"
            >
              {shortcut}
            </span>

            {/* Chosen confirmation overlay */}
            {chosen && (
              <motion.div
                initial={reduced ? false : { opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 grid place-items-center bg-stone-950/45 backdrop-blur-[1px]"
              >
                <span className="inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-tungsten text-stone-50 dark:text-[#141210] shadow-lg">
                  <Check size={22} strokeWidth={2.5} aria-hidden="true" />
                </span>
              </motion.div>
            )}
          </div>

          {/* Crisp editorial metadata beneath the poster */}
          <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5 sm:gap-2.5">
            <div>
              <div className="flex items-start justify-between gap-1.5">
                <h2 className="font-serif text-base sm:text-2xl leading-snug text-stone-900 dark:text-stone-50 line-clamp-2">
                  {film.title}
                </h2>
                {film.voteAverage ? (
                  <span className="shrink-0 font-serif text-xs sm:text-base tabular-nums text-stone-700 dark:text-stone-300">
                    ★ {film.voteAverage.toFixed(1)}
                  </span>
                ) : null}
              </div>
              <p className={`mt-0.5 text-[11px] sm:text-xs tabular-nums ${mutedText} truncate`}>
                <span className="font-serif text-xs sm:text-sm">{film.year ?? '—'}</span>
                {film.runtime ? (
                  <>
                    {' · '}
                    <span className="font-serif text-xs sm:text-sm">{film.runtime}m</span>
                  </>
                ) : null}
                {foreignLang ? ` · ${foreignLang}` : ''}
                <span className="hidden sm:inline">
                  {film.directors?.[0] ? ` · ${film.directors[0]}` : ''}
                </span>
              </p>
              {film.toneHook && (
                <p className="mt-1.5 line-clamp-2 sm:line-clamp-3 text-[11px] sm:text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                  {film.toneHook}
                </p>
              )}
            </div>

            <div className="hidden sm:block space-y-1.5 pt-1">
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span key={tag} className={tagChip}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {providers.length > 0 && (
                <p className={`text-[11px] ${mutedText}`}>
                  {t('round.streamingOn', { providers: providers.map((p) => p.name).join(', ') })}
                </p>
              )}
            </div>
          </div>
        </div>
      </button>

      {/* Expandable synopsis + cast peek (does not trigger vote) */}
      {expanded && (
        <div className="border-t border-[#EAE4D9] px-3 py-2.5 text-xs space-y-1.5 dark:border-[#2A2622] sm:px-5 sm:py-3">
          {film.overview && (
            <p className="leading-relaxed text-stone-700 dark:text-stone-300">{film.overview}</p>
          )}
          {film.cast?.length > 0 && (
            <p className={mutedText}>
              <span className="font-medium text-stone-800 dark:text-stone-200">{t('round.cast')}</span>{' '}
              {film.cast.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Card footer */}
      <div className="flex items-center justify-between border-t border-[#EAE4D9] px-2.5 py-2 text-[11px] sm:text-xs dark:border-[#2A2622] sm:px-5 sm:py-2.5">
        {hasMoreDetails ? (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1 py-0.5 ${mutedText} hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer focus:outline-none focus-visible:underline`}
          >
            {expanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
            <span className="hidden sm:inline">{expanded ? t('round.hideDetails') : t('round.synopsisCast')}</span>
            <span className="sm:hidden">{expanded ? t('round.hide') : t('round.details')}</span>
          </button>
        ) : (
          <span className={mutedText}>{side === 'left' ? 'Left' : 'Right'}</span>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onChoose}
          className="rounded-full px-2.5 sm:px-3 py-1 font-medium text-stone-800 group-hover:bg-[#B86426] group-hover:text-stone-50 dark:text-stone-200 dark:group-hover:bg-[#E59A4D] dark:group-hover:text-[#161310] transition-colors cursor-pointer disabled:opacity-40"
        >
          <span className="hidden sm:inline">{t('round.pickVibe')}</span>
          <span className="sm:hidden">{t('round.pickShort')}</span>
        </button>
      </div>
      </motion.div>
    </LobbyCard3D>
  );
}

export default function PairwiseRound({
  round,
  totalRounds,
  calibrationStage, // 'coarse' | 'fine'
  poolSize,
  pair, // [filmA, filmB] | null
  tasteSignal = null, // { tags: string[], convergencePct: number }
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
  const { t } = useLanguage();
  const [filmA, filmB] = pair || [];
  const [chosenId, setChosenId] = useState(null);
  const [hoverInfo, setHoverInfo] = useState(null); // { poster, side } | null
  const reduced = useReducedMotion();
  const contrastLabel = computePairContrast(filmA, filmB, calibrationStage);

  const pairKey = filmA && filmB ? `${round}-${filmA.id}-${filmB.id}` : 'empty';
  useEffect(() => {
    setChosenId(null);
    setHoverInfo(null);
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
    <div className="relative min-h-dvh ambient-bg flex flex-col overflow-hidden">
      {/* Ultra-subtle ambient cinema poster wash on desktop hover */}
      <AnimatePresence>
        {hoverInfo?.poster && !reduced && (
          <motion.div
            key={hoverInfo.poster}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 hidden sm:block overflow-hidden"
          >
            <img
              src={hoverInfo.poster}
              alt=""
              className="h-full w-full scale-125 object-cover blur-3xl opacity-[0.06] dark:opacity-[0.11]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={onLeave} className={`${quietButton} cursor-pointer`}>
          <ArrowLeft size={16} aria-hidden="true" />
          {leaveLabel}
        </button>

        <div className="flex flex-col items-center gap-1.5">
          <StepPips round={round} totalRounds={totalRounds} done={waitingForOthers} />
          <p className={`text-xs ${mutedText}`}>
            {waitingForOthers ? (
              t('round.waiting')
            ) : (
              <>
                <span className="font-serif text-sm tabular-nums text-stone-900 dark:text-stone-100">
                  {round} / {totalRounds}
                </span>
                {' · '}
                {calibrationStage === 'fine' ? t('round.fineTuning') : t('round.exploring')}
                {poolSize ? (
                  <span className="hidden sm:inline"> · {t('nav.filmsCount', { count: poolSize.toLocaleString() })}</span>
                ) : null}
              </>
            )}
          </p>
        </div>

        <ThemeToggle />
      </header>

      {/* Live "Taste Locking In" Signal Strip + Morphing 6-Axis Fingerprint */}
      {!waitingForOthers && (tasteSignal?.tags?.length > 0 || tasteSignal?.fingerprint?.length === 6) && (
        <div
          aria-live="polite"
          className="relative z-10 mx-auto mt-2.5 flex flex-wrap items-center justify-center gap-2.5 px-4 text-xs"
        >
          {tasteSignal?.fingerprint?.length === 6 && (
            <div className="flex items-center gap-2 rounded-full border border-[#E5DFD4] bg-white/80 pl-1.5 pr-3 py-0.5 dark:border-[#2B2723] dark:bg-[#1A1816]/85 backdrop-blur-xs">
              <TasteFingerprint axes={tasteSignal.fingerprint} variant="mini" />
              <div className="flex flex-col leading-tight">
                <span className={`text-[10px] uppercase tracking-[0.12em] ${mutedText}`}>
                  {t('round.tasteVector')}
                </span>
                <span className="font-serif text-xs tabular-nums text-stone-900 dark:text-stone-100">
                  {tasteSignal.convergencePct > 0
                    ? t('round.locked', { pct: tasteSignal.convergencePct })
                    : t('round.calibrating')}
                </span>
              </div>
            </div>
          )}
          {tasteSignal?.tags?.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {tasteSignal.tags.map((tag) => (
                <span key={tag} className={tagChip}>
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Optional multiplayer progress chips */}
      {players && (
        <div className="relative z-10 mx-auto mt-3 flex w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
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

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-3 py-4 sm:px-6 sm:py-5">
        {waitingForOthers ? (
          <div className="mx-auto max-w-md text-center space-y-4 py-12">
            <Loader2
              size={28}
              className="mx-auto animate-spin text-stone-600 dark:text-stone-400 motion-reduce:animate-none"
              aria-hidden="true"
            />
            <h1 className="font-serif text-3xl text-stone-900 dark:text-stone-50">
              {t('round.waitingTitle')}
            </h1>
            <p className={`text-sm leading-relaxed ${mutedText}`}>
              {t('round.waitingBody')}
            </p>
            {isHost && onComputeNow && (
              <button type="button" onClick={onComputeNow} className={`${secondaryButton} mt-2 cursor-pointer`}>
                {t('round.computeNow')}
              </button>
            )}
          </div>
        ) : filmA && filmB ? (
          <div className="space-y-4 sm:space-y-5">
            <div className="text-center space-y-1">
              {contrastLabel && (
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                  {contrastLabel}
                </p>
              )}
              <h1 className="font-serif text-xl sm:text-3xl text-stone-900 dark:text-stone-50">
                {t('round.question')}
              </h1>
            </div>

            {/* Side-by-side 2-column split on BOTH mobile and desktop */}
            <AnimatePresence mode="wait">
              <div
                key={pairKey}
                className="relative grid grid-cols-2 gap-2.5 sm:gap-8 items-stretch"
              >
                <FilmCard
                  film={filmA}
                  side="left"
                  shortcut="←"
                  disabled={busy}
                  chosen={chosenId === filmA.id}
                  receding={chosenId === filmB.id}
                  reduced={reduced}
                  onHoverChange={setHoverInfo}
                  t={t}
                  onChoose={() => castVote({ winnerId: filmA.id, loserId: filmB.id, neither: false })}
                />

                {/* Kinetic Editorial VS Medallion that leans subtly toward hovered card */}
                <motion.div
                  aria-hidden="true"
                  animate={
                    reduced
                      ? undefined
                      : {
                          x: hoverInfo?.side === 'left' ? -6 : hoverInfo?.side === 'right' ? 6 : 0,
                          scale: hoverInfo ? 1.08 : 1,
                        }
                  }
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="grid pointer-events-none absolute left-1/2 top-[34%] sm:top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 h-8 w-8 sm:h-11 sm:w-11 place-items-center rounded-full border border-tungsten bg-[#F6F2EA] font-serif italic text-xs sm:text-base text-tungsten shadow-md dark:bg-[#11100E]"
                >
                  {hoverInfo?.side === 'left' ? '←' : hoverInfo?.side === 'right' ? '→' : 'vs'}
                </motion.div>

                <FilmCard
                  film={filmB}
                  side="right"
                  shortcut="→"
                  disabled={busy}
                  chosen={chosenId === filmB.id}
                  receding={chosenId === filmA.id}
                  reduced={reduced}
                  onHoverChange={setHoverInfo}
                  t={t}
                  onChoose={() => castVote({ winnerId: filmB.id, loserId: filmA.id, neither: false })}
                />
              </div>
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-0.5">
              {canUndo && onUndo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onUndo}
                  className={`${quietButton} cursor-pointer`}
                >
                  <Undo2 size={15} aria-hidden="true" />
                  {t('round.undo')}
                  <span className="hidden sm:inline text-xs opacity-70 ml-0.5">(Z)</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => castVote({ winnerId: filmA.id, loserId: filmB.id, neither: true })}
                className={`${quietButton} cursor-pointer`}
              >
                {busy && chosenId === 'neither' ? (
                  <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <SkipForward size={15} aria-hidden="true" />
                )}
                {t('round.neither')}
                <span className="hidden sm:inline text-xs opacity-70 ml-0.5">(Space)</span>
              </button>
            </div>
          </div>
        ) : null}
      </main>

      <footer className="relative z-10 px-4 pb-4 text-center text-xs text-stone-600 dark:text-stone-400">
        Movie data and posters from TMDB.
      </footer>
    </div>
  );
}
