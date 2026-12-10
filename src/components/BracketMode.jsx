import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  Film,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import LobbyCard3D from './LobbyCard3D';
import DoubleFeatureModal from './DoubleFeatureModal';
import { fetchMovieTrailer, fetchMovieWatchLink } from '../api/soloApi';
import { useLanguage } from '../context/language';
import { primaryButton, quietButton, secondaryButton, tagChip, tungstenButton, mutedText } from './ui';

// Reconstructs full tournament state cleanly from initial seeds + chronological winner history.
// Makes Undo trivial, deterministic, and bug-free across QF -> SF -> Final!
function deriveBracketState(initialFilms, picks) {
  let roundFilms = initialFilms;
  let pickIdx = 0;
  const completedMatches = [];

  while (roundFilms.length > 1) {
    const matchCount = Math.floor(roundFilms.length / 2);
    const nextRound = [];
    for (let m = 0; m < matchCount; m++) {
      const a = roundFilms[m * 2];
      const b = roundFilms[m * 2 + 1];
      if (pickIdx < picks.length) {
        const winnerId = picks[pickIdx++];
        const winner = winnerId === a.id ? a : b;
        const loser = winnerId === a.id ? b : a;
        nextRound.push(winner);
        completedMatches.push({ stageSize: matchCount, matchIndex: m, winner, loser });
      } else {
        return {
          done: false,
          stageSize: matchCount,
          matchIndex: m,
          totalMatchesInStage: matchCount,
          matchNumber: pickIdx + 1,
          totalMatches: initialFilms.length - 1,
          pair: [a, b],
          completedMatches,
          champion: null,
        };
      }
    }
    roundFilms = nextRound;
  }

  return {
    done: true,
    stageSize: 1,
    matchIndex: 0,
    totalMatchesInStage: 1,
    matchNumber: initialFilms.length - 1,
    totalMatches: initialFilms.length - 1,
    pair: null,
    completedMatches,
    champion: roundFilms[0] || null,
  };
}

function BracketRail({ totalMatches, completedCount, stageSize }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Match ${Math.min(completedCount + 1, totalMatches)} of ${totalMatches}`}>
      {Array.from({ length: totalMatches }, (_, i) => {
        const done = i < completedCount;
        const current = i === completedCount;
        const isFinal = i === totalMatches - 1;
        return (
          <span
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              current
                ? isFinal || stageSize === 1
                  ? 'w-8 bg-tungsten'
                  : 'w-6 bg-tungsten'
                : done
                  ? 'w-2.5 bg-stone-900/80 dark:bg-stone-100/85'
                  : 'w-2.5 bg-stone-300 dark:bg-stone-700'
            }`}
          />
        );
      })}
    </div>
  );
}

// 8-Film Cinema Showdown Elimination Bracket (Quarterfinals -> Semifinals -> Final).
export default function BracketMode({
  films = [],
  poolSize = null,
  region = 'US',
  savedIds = new Set(),
  onToggleSave = null,
  onRestart = null,
  onFetchDoubleFeature = null,
  onComplete = null,
  onLeave,
}) {
  const [picks, setPicks] = useState([]);
  const [chosenId, setChosenId] = useState(null);
  const [hoverPoster, setHoverPoster] = useState(null);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerState, setTrailerState] = useState(null);
  const [dfState, setDfState] = useState(null); // { open, loading, pairing, error }
  const [reportedDone, setReportedDone] = useState(false);
  const reduced = useReducedMotion();
  const { t } = useLanguage();

  // Reset if a fresh bracket is loaded.
  const seedKey = films.map((f) => f.id).join('-');
  useEffect(() => {
    setPicks([]);
    setChosenId(null);
    setHoverPoster(null);
    setTrailerOpen(false);
    setTrailerState(null);
    setReportedDone(false);
  }, [seedKey]);

  const state = useMemo(() => deriveBracketState(films, picks), [films, picks]);
  const [filmA, filmB] = state.pair || [];

  useEffect(() => {
    if (state.done && state.champion && !reportedDone) {
      setReportedDone(true);
      const finalists = state.completedMatches
        .filter((m) => m.stageSize <= 2)
        .map((m) => m.loser);
      onComplete?.({
        champion: state.champion,
        runnerUps: finalists.reverse().slice(0, 2),
      });
    }
  }, [state.done, state.champion, state.completedMatches, reportedDone, onComplete]);

  const chooseWinner = (winnerId) => {
    if (chosenId !== null || state.done) return;
    setChosenId(winnerId);
    const delay = reduced ? 0 : 190;
    setTimeout(() => {
      setPicks((prev) => [...prev, winnerId]);
      setChosenId(null);
      setHoverPoster(null);
    }, delay);
  };

  const handleUndo = () => {
    if (picks.length === 0) return;
    setChosenId(null);
    setPicks((prev) => prev.slice(0, -1));
  };

  // Keyboard shortcuts: ArrowLeft/1, ArrowRight/2, Z/Backspace -> Undo
  useEffect(() => {
    function onKeyDown(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === 'Backspace' || e.key === 'z' || e.key === 'Z') && picks.length > 0 && !state.done) {
        e.preventDefault();
        setChosenId(null);
        setPicks((prev) => prev.slice(0, -1));
        return;
      }
      if (state.done || !filmA || !filmB || chosenId !== null) return;
      if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        chooseWinner(filmA.id);
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        chooseWinner(filmB.id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  async function handleToggleTrailer(movieId) {
    if (trailerOpen) {
      setTrailerOpen(false);
      return;
    }
    setTrailerOpen(true);
    if (trailerState?.key || trailerState?.empty) return;
    setTrailerState({ loading: true });
    try {
      const found = await fetchMovieTrailer(movieId);
      setTrailerState(found ? { loading: false, ...found } : { loading: false, empty: true });
    } catch {
      setTrailerState({ loading: false, empty: true });
    }
  }

  async function handleOpenWatchLink(movie) {
    try {
      const link = await fetchMovieWatchLink(movie.id, region);
      if (link) {
        window.open(link, '_blank', 'noopener,noreferrer');
        return;
      }
    } catch {
      // fallback
    }
    window.open(
      `https://www.themoviedb.org/movie/${movie.id}/watch?locale=${region}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  async function handleOpenDoubleFeature(movie) {
    if (!onFetchDoubleFeature) return;
    setDfState({ open: true, loading: true, pairing: null, error: null });
    try {
      const pairing = await onFetchDoubleFeature(movie.id);
      setDfState({ open: true, loading: false, pairing, error: null });
    } catch (err) {
      setDfState({ open: true, loading: false, pairing: null, error: err.message });
    }
  }

  // --- CHAMPION SCREENING TICKET ---
  if (state.done && state.champion) {
    const champ = state.champion;
    const defeatedPath = state.completedMatches
      .filter((m) => m.winner.id === champ.id)
      .map((m) => m.loser);
    const providers = [...(champ.providers?.flatrate || []), ...(champ.providers?.free || [])];

    return (
      <div className="min-h-dvh ambient-bg flex flex-col">
        <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
          <button type="button" onClick={onLeave} className={`${quietButton} cursor-pointer`}>
            <ArrowLeft size={16} aria-hidden="true" />
            {t('bracket.home')}
          </button>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
          <div className="w-full max-w-3xl space-y-6">
            <div className="text-center space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                <Trophy size={13} aria-hidden="true" />
                {t('bracket.champEyebrow')}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
                {t('bracket.champTitle')}
              </h1>
            </div>

            <motion.article
              initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="programme-card film-gate overflow-hidden rounded-3xl"
            >
              {champ.backdropUrl && (
                <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-stone-900">
                  <img src={champ.backdropUrl} alt="" className="h-full w-full object-cover opacity-90" />
                  <div className="absolute inset-0 bg-gradient-to-t from-white via-white/30 to-transparent dark:from-[#1A1816] dark:via-[#1A1816]/40" />
                </div>
              )}

              <div className={`p-5 sm:p-7 ${champ.backdropUrl ? '-mt-20 relative z-10' : ''}`}>
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  <div className="w-32 sm:w-40 shrink-0 aspect-[2/3] overflow-hidden rounded-2xl bg-stone-200 dark:bg-stone-800 poster-lift ring-4 ring-white dark:ring-[#1A1816]">
                    {champ.posterUrl && (
                      <img src={champ.posterUrl} alt={`${champ.title} poster`} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-3 sm:pt-12">
                    <div>
                      <h2 className="font-serif text-3xl sm:text-4xl text-stone-900 dark:text-stone-50">
                        {champ.title}
                      </h2>
                      <p className={`mt-1 text-sm ${mutedText}`}>
                        <span className="font-serif tabular-nums">{champ.year ?? '—'}</span>
                        {champ.runtime ? ` · ${champ.runtime}m` : ''}
                        {champ.voteAverage ? ` · ★ ${champ.voteAverage.toFixed(1)}` : ''}
                        {champ.directors?.[0] ? ` · Dir. ${champ.directors[0]}` : ''}
                      </p>
                    </div>

                    {champ.overview && (
                      <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                        {champ.overview}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {(champ.genres || []).map((g) => (
                        <span key={g} className={tagChip}>
                          {g}
                        </span>
                      ))}
                    </div>

                    {providers.length > 0 && (
                      <p className={`text-xs ${mutedText}`}>
                        Watch right now on{' '}
                        <span className="font-medium text-stone-900 dark:text-stone-100">
                          {providers.map((p) => p.name).join(', ')}
                        </span>
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggleTrailer(champ.id)}
                        className={`${secondaryButton} px-3.5 py-2 text-xs cursor-pointer`}
                      >
                        {trailerOpen ? <X size={13} /> : <Play size={13} />}
                        {trailerOpen ? t('results.hideTrailer') : t('results.trailer')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenWatchLink(champ)}
                        className={`${secondaryButton} px-3.5 py-2 text-xs cursor-pointer`}
                      >
                        <ExternalLink size={13} />
                        {t('bracket.whereToWatch')}
                      </button>
                      {onFetchDoubleFeature && (
                        <button
                          type="button"
                          onClick={() => handleOpenDoubleFeature(champ)}
                          className={`${tungstenButton} px-3.5 py-2 text-xs cursor-pointer`}
                        >
                          <Film size={13} />
                          {t('bracket.pairDoubleFeature')}
                        </button>
                      )}
                      {onToggleSave && (
                        <button
                          type="button"
                          onClick={() => onToggleSave(champ)}
                          className={`${secondaryButton} px-3.5 py-2 text-xs cursor-pointer`}
                        >
                          {savedIds.has(champ.id) ? <Check size={13} /> : <Bookmark size={13} />}
                          {savedIds.has(champ.id) ? t('results.saved') : t('results.save')}
                        </button>
                      )}
                    </div>

                    {trailerOpen && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-stone-300 bg-stone-950 dark:border-stone-700">
                        {trailerState?.key ? (
                          <div className="aspect-video w-full">
                            <iframe
                              src={`https://www.youtube-nocookie.com/embed/${trailerState.key}?rel=0`}
                              title={`${champ.title} trailer`}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              className="h-full w-full border-0"
                            />
                          </div>
                        ) : (
                          <div className="py-6 text-center text-xs text-stone-300">
                            {trailerState?.loading ? 'Loading trailer…' : 'No official trailer found.'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Perforated championship path stub */}
              {defeatedPath.length > 0 && (
                <div className="ticket-tear px-6 py-4 bg-[#FAF6EE]/70 dark:bg-[#141210]/85 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={`uppercase tracking-[0.12em] font-medium ${mutedText}`}>
                    Road to the crown
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-stone-700 dark:text-stone-300">
                    {defeatedPath.map((loser, idx) => (
                      <span key={loser.id} className={tagChip}>
                        {idx === 0 ? 'QF' : idx === 1 ? 'SF' : 'Final'}: beat {loser.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </motion.article>

            <div className="flex flex-wrap justify-center gap-3">
              {onRestart && (
                <button type="button" onClick={onRestart} className={`${primaryButton} cursor-pointer`}>
                  <RotateCcw size={16} aria-hidden="true" />
                  Run another 8-film Showdown
                </button>
              )}
              <button type="button" onClick={onLeave} className={`${secondaryButton} cursor-pointer`}>
                Back to calibration console
              </button>
            </div>
          </div>
        </main>

        <AnimatePresence>
          {dfState?.open && (
            <DoubleFeatureModal
              pairing={dfState.pairing}
              loading={dfState.loading}
              error={dfState.error}
              savedIds={savedIds}
              onToggleSave={onToggleSave}
              onClose={() => setDfState(null)}
            />
          )}
        </AnimatePresence>
      </div>
    );
  }

  const pairKey = filmA && filmB ? `b-${state.matchNumber}-${filmA.id}-${filmB.id}` : 'empty';

  return (
    <div className="relative min-h-dvh ambient-bg flex flex-col overflow-hidden">
      {/* Ambient hover backdrop wash */}
      <AnimatePresence>
        {hoverPoster && !reduced && (
          <motion.div
            key={hoverPoster}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 hidden sm:block overflow-hidden"
          >
            <img
              src={hoverPoster}
              alt=""
              className="h-full w-full scale-125 object-cover blur-3xl opacity-[0.06] dark:opacity-[0.11]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={onLeave} className={`${quietButton} cursor-pointer`}>
          <ArrowLeft size={16} aria-hidden="true" />
          {t('bracket.exit')}
        </button>

        <div className="flex flex-col items-center gap-1.5">
          <BracketRail
            totalMatches={state.totalMatches}
            completedCount={picks.length}
            stageSize={state.stageSize}
          />
          <p className={`text-xs ${mutedText}`}>
            <span className="font-medium text-tungsten">
              {state.stageSize === 1 ? t('bracket.final') : state.stageSize === 2 ? t('bracket.sf') : t('bracket.qf')}
              {state.totalMatchesInStage > 1
                ? ` ${state.matchIndex + 1} / ${state.totalMatchesInStage}`
                : ''}
            </span>
            {' · '}
            <span className="font-serif tabular-nums">
              {t('bracket.matchOf', { num: state.matchNumber, total: state.totalMatches })}
            </span>
            {poolSize ? (
              <span className="hidden sm:inline"> · Seeded from {poolSize.toLocaleString()} films</span>
            ) : null}
          </p>
        </div>

        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-3 py-4 sm:px-6 sm:py-5">
        {filmA && filmB && (
          <div className="space-y-4 sm:space-y-5">
            <div className="text-center space-y-1">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                <Sparkles size={12} aria-hidden="true" />
                {state.stageSize === 1 ? 'Winner Takes Tonight' : 'Cinema Showdown · 8-Film Bracket'}
              </p>
              <h1 className="font-serif text-xl sm:text-3xl text-stone-900 dark:text-stone-50">
                {state.stageSize === 1
                  ? 'Crown tonight’s film'
                  : 'Which advances to the next round?'}
              </h1>
            </div>

            <AnimatePresence mode="wait">
              <div key={pairKey} className="relative grid grid-cols-2 gap-2.5 sm:gap-8 items-stretch">
                {[
                  { film: filmA, side: 'left', shortcut: '←' },
                  { film: filmB, side: 'right', shortcut: '→' },
                ].map(({ film, side, shortcut }) => {
                  const chosen = chosenId === film.id;
                  const receding = chosenId !== null && !chosen;
                  return (
                    <LobbyCard3D
                      key={film.id}
                      disabled={chosenId !== null}
                      maxTilt={4.5}
                      className="flex w-full rounded-2xl"
                    >
                      <motion.button
                        type="button"
                        disabled={chosenId !== null}
                        onClick={() => chooseWinner(film.id)}
                        onMouseEnter={() => setHoverPoster(film.posterUrl || null)}
                        onMouseLeave={() => setHoverPoster(null)}
                        initial={reduced ? false : { opacity: 0, x: side === 'left' ? -16 : 16, scale: 0.97 }}
                        animate={
                          reduced
                            ? { opacity: receding ? 0.45 : 1 }
                            : chosen
                              ? { opacity: 1, x: 0, scale: 1.02 }
                              : receding
                                ? { opacity: 0.4, x: side === 'left' ? -10 : 10, scale: 0.95 }
                                : { opacity: 1, x: 0, scale: 1 }
                        }
                        exit={reduced ? undefined : { opacity: 0, y: chosen ? -12 : 8 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className={`group relative flex w-full flex-col rounded-2xl programme-card film-gate p-2.5 sm:p-5 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B86426] dark:focus-visible:ring-[#E59A4D] ${
                          chosen
                            ? 'ring-2 ring-[#B86426] dark:ring-[#E59A4D]'
                            : 'hover:border-stone-400 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="relative w-full aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift">
                          {film.posterUrl ? (
                            <img
                              src={film.posterUrl}
                              alt={`${film.title} poster`}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
                            />
                          ) : (
                            <div className="grid h-full w-full place-items-center p-3 text-center font-serif text-base text-stone-500">
                              {film.title}
                            </div>
                          )}
                          <span
                            aria-hidden="true"
                            className="hidden sm:inline-flex absolute right-2.5 top-2.5 items-center justify-center rounded-md bg-stone-950/75 px-2 py-0.5 text-xs font-medium text-stone-50 dark:bg-stone-100/90 dark:text-stone-900"
                          >
                            {shortcut}
                          </span>
                          {chosen && (
                            <motion.div
                              initial={reduced ? false : { opacity: 0, scale: 0.85 }}
                              animate={{ opacity: 1, scale: 1 }}
                              className="absolute inset-0 grid place-items-center bg-stone-950/45 backdrop-blur-[1px]"
                            >
                              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-tungsten text-stone-50 dark:text-[#141210] shadow-lg">
                                <Trophy size={20} aria-hidden="true" />
                              </span>
                            </motion.div>
                          )}
                        </div>

                        <div className="mt-3 space-y-1.5 flex-1">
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
                          <p className={`text-[11px] sm:text-xs tabular-nums ${mutedText} truncate`}>
                            {film.year ?? '—'}
                            {film.runtime ? ` · ${film.runtime}m` : ''}
                            {film.directors?.[0] ? ` · ${film.directors[0]}` : ''}
                          </p>
                          {film.toneHook && (
                            <p className="line-clamp-2 text-[11px] sm:text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                              {film.toneHook}
                            </p>
                          )}
                          <div className="hidden sm:flex flex-wrap gap-1.5 pt-1">
                            {(film.genres || []).slice(0, 3).map((g) => (
                              <span key={g} className={tagChip}>
                                {g}
                              </span>
                            ))}
                          </div>
                        </div>
                      </motion.button>
                    </LobbyCard3D>
                  );
                })}

                <div
                  aria-hidden="true"
                  className="grid pointer-events-none absolute left-1/2 top-[34%] sm:top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 h-8 w-8 sm:h-11 sm:w-11 place-items-center rounded-full border border-tungsten bg-[#F6F2EA] font-serif italic text-xs sm:text-base text-tungsten shadow-sm dark:bg-[#11100E]"
                >
                  vs
                </div>
              </div>
            </AnimatePresence>

            {picks.length > 0 && (
              <div className="flex justify-center">
                <button type="button" onClick={handleUndo} className={`${quietButton} cursor-pointer`}>
                  <Undo2 size={14} aria-hidden="true" />
                  Undo last matchup <span className="hidden sm:inline opacity-70">(Z)</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
