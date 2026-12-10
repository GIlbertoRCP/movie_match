import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  Film,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldBan,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { fetchMovieTrailer, fetchMovieWatchLink } from '../api/soloApi';
import TasteFingerprint from './TasteFingerprint';
import DoubleFeatureModal from './DoubleFeatureModal';
import { useLanguage } from '../context/language';
import { secondaryButton, quietButton, tagChip, tungstenChip, mutedText } from './ui';

const STEER_CONTROLS = [
  { axisId: 'tone', direction: 1, key: 'results.steerDarker' },
  { axisId: 'tone', direction: -1, key: 'results.steerLighter' },
  { axisId: 'pace', direction: 1, key: 'results.steerFaster' },
  { axisId: 'pace', direction: -1, key: 'results.steerSlower' },
  { axisId: 'reality', direction: 1, key: 'results.steerWeirder' },
  { axisId: 'reality', direction: -1, key: 'results.steerGrounded' },
  { axisId: 'era', direction: -1, key: 'results.steerOlder' },
  { axisId: 'era', direction: 1, key: 'results.steerNewer' },
];

function AffinityMeters({ breakdown }) {
  const { t } = useLanguage();
  if (!breakdown) return null;
  const rows = [
    { label: t('results.tonalFit'), value: breakdown.tone },
    { label: t('results.themes'), value: breakdown.themes },
    { label: t('results.acclaim'), value: breakdown.acclaim },
  ].filter((r) => typeof r.value === 'number');
  if (!rows.length) return null;

  return (
    <div className="grid grid-cols-3 gap-3 pt-1">
      {rows.map((r) => (
        <div key={r.label} className="space-y-1">
          <div className="flex items-baseline justify-between text-[11px]">
            <span className={mutedText}>{r.label}</span>
            <span className="font-serif text-xs tabular-nums text-stone-900 dark:text-stone-100">
              {r.value}%
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
            <div
              className="h-full rounded-full bg-stone-900 transition-[width] duration-500 motion-reduce:transition-none dark:bg-stone-100"
              style={{ width: `${r.value}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function CompatibilityBars({ playerScores, you }) {
  if (!Array.isArray(playerScores) || playerScores.length === 0) return null;
  const minPct = Math.min(...playerScores.map((p) => p.matchPct));
  const maxPct = Math.max(...playerScores.map((p) => p.matchPct));

  return (
    <div className="mt-3.5 space-y-2 border-t border-stone-200/80 pt-3 dark:border-stone-800">
      <div className="flex items-center justify-between">
        <p className={`text-[11px] font-medium uppercase tracking-[0.08em] ${mutedText}`}>
          Room compatibility
        </p>
        <span className={`text-[11px] tabular-nums ${mutedText}`}>
          Floor <strong className="font-serif text-xs text-stone-900 dark:text-stone-100">{minPct}%</strong> · Peak{' '}
          <strong className="font-serif text-xs text-stone-900 dark:text-stone-100">{maxPct}%</strong>
        </span>
      </div>
      {playerScores.map((ps) => {
        const isYou = ps.playerId === you;
        return (
          <div key={ps.playerId} className="flex items-center gap-2.5 text-xs">
            <span
              aria-hidden="true"
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold ${
                isYou
                  ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                  : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
              }`}
            >
              {ps.name.trim().charAt(0).toUpperCase() || '?'}
            </span>
            <span className={`w-20 truncate ${isYou ? 'font-semibold text-stone-900 dark:text-stone-100' : mutedText}`}>
              {isYou ? `${ps.name} (you)` : ps.name}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
              <div
                className="h-full rounded-full bg-stone-900 transition-[width] duration-500 motion-reduce:transition-none dark:bg-stone-100"
                style={{ width: `${ps.matchPct}%` }}
              />
            </div>
            <span className="w-9 text-right font-serif text-sm tabular-nums text-stone-900 dark:text-stone-100">
              {ps.matchPct}%
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TrailerDrawer({ movie, trailerState }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-stone-300 bg-stone-950 dark:border-stone-700">
      {trailerState?.loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-stone-300">
          <Loader2 size={16} className="animate-spin motion-reduce:animate-none" />
          Loading official trailer…
        </div>
      ) : trailerState?.key ? (
        <div className="aspect-video w-full">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailerState.key}?rel=0`}
            title={`${movie.title} — ${trailerState.name}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <div className="py-6 text-center text-xs text-stone-300">
          No official YouTube trailer available for this title.
        </div>
      )}
    </div>
  );
}

function FilmDetailModal({
  movie,
  isSaved,
  trailerState,
  trailerOpen,
  watchLinkBusy,
  onToggleTrailer,
  onOpenWatchLink,
  onToggleSave,
  onClose,
}) {
  useEffect(() => {
    if (!movie) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movie, onClose]);

  if (!movie) return null;
  const providers = [...(movie.providers?.flatrate || []), ...(movie.providers?.free || [])];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card relative max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-3xl"
      >
        {movie.backdropUrl && (
          <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-stone-900">
            <img src={movie.backdropUrl} alt="" className="h-full w-full object-cover opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-t from-white via-white/30 to-stone-950/40 dark:from-[#1A1816] dark:via-[#1A1816]/40 dark:to-stone-950/40" />
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close film details"
          className="absolute right-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-950/75 text-stone-100 hover:bg-stone-950 cursor-pointer"
        >
          <X size={16} />
        </button>

        <div className={`p-5 sm:p-6 space-y-4 ${movie.backdropUrl ? '-mt-16 relative z-10' : ''}`}>
          <div className="flex gap-4 sm:gap-5 items-end">
            <div className="w-24 sm:w-32 shrink-0 aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift ring-4 ring-white dark:ring-[#1A1816]">
              {movie.posterUrl && (
                <img src={movie.posterUrl} alt={`${movie.title} poster`} className="h-full w-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <h2 id="detail-modal-title" className="font-serif text-2xl sm:text-3xl leading-tight text-stone-900 dark:text-stone-50">
                {movie.title}
              </h2>
              <p className={`mt-1 text-xs sm:text-sm ${mutedText}`}>
                <span className="font-serif tabular-nums">{movie.year ?? '—'}</span>
                {movie.runtime ? ` · ${movie.runtime}m` : ''}
                {movie.voteAverage ? ` · ★ ${movie.voteAverage.toFixed(1)}` : ''}
                {movie.directors?.length ? ` · Dir. ${movie.directors.join(', ')}` : ''}
              </p>
            </div>
          </div>

          {movie.overview && (
            <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {movie.overview}
            </p>
          )}

          {movie.cast?.length > 0 && (
            <p className={`text-xs ${mutedText}`}>
              <span className="font-medium text-stone-900 dark:text-stone-100">Starring:</span>{' '}
              {movie.cast.join(', ')}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[...(movie.genres || []), ...(movie.keywords || []).slice(0, 5)].map((t) => (
              <span key={t} className={tagChip}>
                {t}
              </span>
            ))}
          </div>

          {providers.length > 0 && (
            <p className={`text-xs ${mutedText}`}>
              Streaming on{' '}
              <span className="font-medium text-stone-900 dark:text-stone-100">
                {providers.map((p) => p.name).join(', ')}
              </span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onToggleTrailer(movie.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 cursor-pointer"
            >
              {trailerOpen ? <X size={13} /> : <Play size={13} />}
              {trailerOpen ? 'Hide trailer' : 'Watch trailer'}
            </button>
            <button
              type="button"
              disabled={watchLinkBusy}
              onClick={() => onOpenWatchLink(movie)}
              className={`${secondaryButton} px-4 py-2 text-xs cursor-pointer`}
            >
              <ExternalLink size={13} />
              Where to watch
            </button>
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(movie)}
                className={`${secondaryButton} px-4 py-2 text-xs cursor-pointer`}
              >
                {isSaved ? <Check size={13} /> : <Bookmark size={13} />}
                {isSaved ? 'Saved' : 'Save to list'}
              </button>
            )}
          </div>

          {trailerOpen && <TrailerDrawer movie={movie} trailerState={trailerState} />}
        </div>
      </motion.div>
    </div>
  );
}

function ActionRow({
  movie,
  isSaved,
  isBusy,
  trailerOpen,
  watchLinkBusy,
  onToggleTrailer,
  onOpenWatchLink,
  onToggleSave,
  onMarkSeen,
  onReroll,
  onMoreLikeThis,
  onDoubleFeature,
  onGoldenVeto,
  onBoostStar,
  myFinalistVote = null,
  compact = false,
}) {
  const { t } = useLanguage();
  const pad = compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2';
  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-2">
      <button
        type="button"
        onClick={() => onToggleTrailer(movie.id)}
        className={`inline-flex items-center gap-1.5 rounded-xl ${pad} text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
          trailerOpen
            ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
            : 'bg-[#EFEAE0]/90 text-stone-800 hover:bg-[#E5DEC9] dark:bg-[#25221E] dark:text-stone-200 dark:hover:bg-[#312D27]'
        }`}
      >
        {trailerOpen ? <X size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
        {trailerOpen ? t('results.hideTrailer') : t('results.trailer')}
      </button>

      <button
        type="button"
        disabled={watchLinkBusy}
        onClick={() => onOpenWatchLink(movie)}
        className={`${secondaryButton} ${pad} text-xs cursor-pointer`}
      >
        {watchLinkBusy ? (
          <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <ExternalLink size={13} aria-hidden="true" />
        )}
        {t('results.watch')}
      </button>

      {onToggleSave && (
        <button
          type="button"
          onClick={() => onToggleSave(movie)}
          className={`inline-flex items-center gap-1.5 rounded-xl ${pad} text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
            isSaved
              ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
              : 'bg-[#EFEAE0]/90 text-stone-800 hover:bg-[#E5DEC9] dark:bg-[#25221E] dark:text-stone-200 dark:hover:bg-[#312D27]'
          }`}
        >
          {isSaved ? <Check size={13} aria-hidden="true" /> : <Bookmark size={13} aria-hidden="true" />}
          {isSaved ? t('results.saved') : t('results.save')}
        </button>
      )}

      {onMarkSeen && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onMarkSeen(movie.id, movie)}
          className={`${quietButton} ${pad} text-xs cursor-pointer`}
        >
          <EyeOff size={13} aria-hidden="true" />
          {t('results.seen')}
        </button>
      )}

      {onReroll && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onReroll(movie.id)}
          className={`${quietButton} ${pad} text-xs cursor-pointer`}
        >
          <RefreshCw size={13} aria-hidden="true" />
          {t('results.reroll')}
        </button>
      )}

      {onMoreLikeThis && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onMoreLikeThis(movie)}
          className={`${quietButton} ${pad} text-xs cursor-pointer`}
        >
          <Compass size={13} aria-hidden="true" />
          {t('results.moreLikeBtn')}
        </button>
      )}

      {onDoubleFeature && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDoubleFeature(movie)}
          className={`${quietButton} ${pad} text-xs text-tungsten cursor-pointer`}
        >
          <Film size={13} aria-hidden="true" />
          {t('results.doubleFeature')}
        </button>
      )}

      {onBoostStar && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onBoostStar(movie.id)}
          className={`inline-flex items-center gap-1 rounded-full ${pad} text-xs font-medium transition-colors cursor-pointer ${
            myFinalistVote?.boostId === movie.id
              ? 'bg-tungsten-soft border border-tungsten text-tungsten'
              : 'text-stone-600 hover:bg-stone-200/70 dark:text-stone-400 dark:hover:bg-stone-800/70'
          }`}
          title="Spend your 1 Boost Star to lift this contender"
        >
          <Star size={12} aria-hidden="true" />
          {myFinalistVote?.boostId === movie.id ? 'Boosted' : 'Boost'}
        </button>
      )}

      {onGoldenVeto && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onGoldenVeto(movie.id)}
          className={`${quietButton} ${pad} text-xs cursor-pointer hover:text-red-500`}
          title="Use your 1 secret Golden Veto to eliminate this film"
        >
          <ShieldBan size={12} aria-hidden="true" />
          Golden Veto
        </button>
      )}
    </div>
  );
}

export default function MatchBreakdown({
  recommendations = [],
  savedIds = new Set(),
  busyMovieId = null,
  region = 'US',
  voteHistory = [],
  fingerprint = null,
  steerHistory = [],
  steeringBusy = false,
  extendingBusy = false,
  canExtend = false,
  onSteer = null,
  onExtend = null,
  onFetchDoubleFeature = null,
  onMarkSeen,
  onReroll,
  onToggleSave,
  onMoreLikeThis = null,
  onGoldenVeto = null,
  onBoostStar = null,
  myFinalistVote = null,
  onExportTicket = null,
  // Optional multiplayer consensus props
  isMultiplayer = false,
  you = null,
  isHost = false,
  consensusMode = 'nash',
  onChangeConsensusMode = null,
}) {
  const [trailers, setTrailers] = useState({});
  const [openTrailerId, setOpenTrailerId] = useState(null);
  const [watchLinkBusyId, setWatchLinkBusyId] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [detailMovie, setDetailMovie] = useState(null);
  const [recapOpen, setRecapOpen] = useState(false);
  const [dfState, setDfState] = useState(null); // { open, loading, pairing, error }
  const reduced = useReducedMotion();
  const { t } = useLanguage();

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

  async function handleToggleTrailer(movieId) {
    if (openTrailerId === movieId) {
      setOpenTrailerId(null);
      return;
    }
    setOpenTrailerId(movieId);
    if (trailers[movieId]) return;
    setTrailers((prev) => ({ ...prev, [movieId]: { loading: true } }));
    try {
      const result = await fetchMovieTrailer(movieId);
      setTrailers((prev) => ({
        ...prev,
        [movieId]: result ? { loading: false, ...result } : { loading: false, missing: true },
      }));
    } catch {
      setTrailers((prev) => ({ ...prev, [movieId]: { loading: false, missing: true } }));
    }
  }

  async function handleOpenWatchLink(movie) {
    setWatchLinkBusyId(movie.id);
    try {
      const link = await fetchMovieWatchLink(movie.id, region);
      const target = link || `https://www.themoviedb.org/movie/${movie.id}/watch`;
      window.open(target, '_blank', 'noopener,noreferrer');
    } catch {
      window.open(`https://www.themoviedb.org/movie/${movie.id}/watch`, '_blank', 'noopener,noreferrer');
    } finally {
      setWatchLinkBusyId(null);
    }
  }

  async function handleCopyPicks() {
    const header = isMultiplayer ? 'Movie Match — Tonight’s Group Picks:' : 'Movie Match — Tonight’s Picks:';
    const lines = recommendations.map((item, i) => {
      const pct = isMultiplayer ? item.groupScore : item.matchPct;
      const providers = [...(item.movie.providers?.flatrate || []), ...(item.movie.providers?.free || [])]
        .map((p) => p.name)
        .join(', ');
      return `${i + 1}. ${item.movie.title} (${item.movie.year ?? '—'}) — ${pct}% match${
        providers ? ` · Stream: ${providers}` : ''
      }`;
    });
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  }

  if (!recommendations.length) {
    return (
      <div className="programme-card rounded-2xl p-8 text-center">
        <h2 className="font-serif text-2xl text-stone-900 dark:text-stone-50">
          You&apos;ve cleared the pool
        </h2>
        <p className={`mt-2 text-sm ${mutedText}`}>
          No remaining unwatched films match the current filters. Start a fresh calibration or relax a filter.
        </p>
      </div>
    );
  }

  const [heroItem, ...runnerUps] = recommendations;
  const heroMovie = heroItem.movie;
  const heroPct = isMultiplayer ? heroItem.groupScore : heroItem.matchPct;
  const heroProviders = [...(heroMovie.providers?.flatrate || []), ...(heroMovie.providers?.free || [])];
  const layoutTransition = reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 30 };
  const consensusModeOptions = [
    { id: 'nash', label: t('results.modeNash'), hint: t('results.modeNashHint') },
    { id: 'egalitarian', label: t('results.modeEgal'), hint: t('results.modeEgalHint') },
    { id: 'wildcard', label: t('results.modeWild'), hint: t('results.modeWildHint') },
  ];

  return (
    <LayoutGroup>
      <div className="space-y-6">
        {/* Optional Live Multiplayer Consensus Mode Switcher */}
        {isMultiplayer && (
          <div className="programme-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl p-4">
            <div>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{t('results.consensusRule')}</p>
              <p className={`text-xs ${mutedText}`}>
                {consensusModeOptions.find((o) => o.id === consensusMode)?.hint}
              </p>
            </div>
            <div
              className="flex rounded-xl bg-[#EFEAE0] p-1 dark:bg-[#25221E]"
              role="radiogroup"
              aria-label="Consensus mode"
            >
              {consensusModeOptions.map((opt) => {
                const active = consensusMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!isHost && !active}
                    onClick={() => isHost && onChangeConsensusMode?.(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                        : isHost
                          ? 'text-stone-700 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800/60 cursor-pointer'
                          : 'text-stone-500 opacity-60 cursor-default'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Semantic Vector Steering Bar (Solo Mode) */}
        {!isMultiplayer && onSteer && (
          <div className="programme-card rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={14} className="text-tungsten" aria-hidden="true" />
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-700 dark:text-stone-300">
                  {t('results.steerHeader')}
                </p>
              </div>
              {steerHistory.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {steerHistory.slice(-4).map((s, i) => (
                    <span key={`${s.axisId}-${i}`} className={tungstenChip}>
                      +{s.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STEER_CONTROLS.map((ctrl) => (
                <button
                  key={`${ctrl.axisId}-${ctrl.direction}`}
                  type="button"
                  disabled={steeringBusy}
                  onClick={() => onSteer(ctrl.axisId, ctrl.direction)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5DFD4] bg-[#F6F2EA]/80 px-3 py-1 text-xs font-medium text-stone-800 hover:border-tungsten hover:text-tungsten active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 dark:border-[#2C2824] dark:bg-[#141210] dark:text-stone-200"
                >
                  <Plus size={11} className="opacity-70" aria-hidden="true" />
                  {t(ctrl.key)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* HERO #1 — Theatrical Feature Presentation Card */}
        <motion.article
          key={heroMovie.id}
          layout={!reduced}
          layoutId={`pick-card-${heroMovie.id}`}
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={layoutTransition}
          aria-label={`Top pick: ${heroMovie.title}`}
          className="programme-card film-gate overflow-hidden rounded-3xl"
        >
          {/* Cinematic Backdrop Banner */}
          {heroMovie.backdropUrl && (
            <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-stone-900">
              <img
                src={heroMovie.backdropUrl}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-cover object-center opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-white via-white/30 to-stone-950/35 dark:from-[#1A1816] dark:via-[#1A1816]/40 dark:to-stone-950/35" />
              <div className="absolute left-5 top-4 flex items-center gap-2">
                <span className="rounded-full bg-stone-950/80 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-100 backdrop-blur-xs">
                  {t('results.featureBadge')}
                </span>
              </div>
            </div>
          )}

          <div className={`p-5 sm:p-6 ${heroMovie.backdropUrl ? '-mt-16 sm:-mt-20 relative z-10' : ''}`}>
            <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 items-start">
              {/* Clickable Overlapping Lifted 2:3 Poster */}
              <button
                type="button"
                onClick={() => setDetailMovie(heroMovie)}
                aria-label={`Open full details for ${heroMovie.title}`}
                className="w-32 sm:w-40 shrink-0 aspect-[2/3] overflow-hidden rounded-2xl bg-stone-200 dark:bg-stone-800 poster-lift ring-4 ring-white dark:ring-[#1A1816] cursor-pointer transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none"
              >
                {heroMovie.posterUrl ? (
                  <img
                    src={heroMovie.posterUrl}
                    alt={`${heroMovie.title} poster`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center p-2 text-center font-serif text-base text-stone-600">
                    {heroMovie.title}
                  </div>
                )}
              </button>

              {/* Hero Metadata + Why It Won */}
              <div className={`min-w-0 flex-1 space-y-3 ${heroMovie.backdropUrl ? 'sm:pt-14' : ''}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    {!heroMovie.backdropUrl && (
                      <span className={`text-[11px] font-medium uppercase tracking-[0.14em] ${mutedText}`}>
                        Feature Presentation · #1 Pick
                      </span>
                    )}
                    <h2 className="font-serif text-3xl sm:text-4xl leading-tight text-stone-900 dark:text-stone-50">
                      <button
                        type="button"
                        onClick={() => setDetailMovie(heroMovie)}
                        className="text-left hover:underline underline-offset-4 cursor-pointer"
                      >
                        {heroMovie.title}
                      </button>
                    </h2>
                    <p className={`mt-1 text-sm ${mutedText}`}>
                      <span className="font-serif tabular-nums">{heroMovie.year ?? '—'}</span>
                      {heroMovie.runtime ? (
                        <>
                          {' · '}
                          <span className="font-serif tabular-nums">{heroMovie.runtime}m</span>
                        </>
                      ) : null}
                      {heroMovie.voteAverage ? (
                        <>
                          {' · '}
                          <span className="font-serif tabular-nums">★ {heroMovie.voteAverage.toFixed(1)}</span>
                        </>
                      ) : null}
                      {heroMovie.directors?.[0] ? ` · Dir. ${heroMovie.directors[0]}` : ''}
                    </p>
                  </div>

                  {/* Match Medallion */}
                  <div className="shrink-0 rounded-2xl bg-stone-900 px-3.5 py-2 text-center text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]">
                    <p className="font-serif text-3xl leading-none tabular-nums">{heroPct}%</p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] opacity-80">
                      {isMultiplayer ? 'group fit' : 'match'}
                    </p>
                  </div>
                </div>

                {heroMovie.overview && (
                  <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                    {heroMovie.overview}
                  </p>
                )}

                {/* Why It Won Editorial Callout + Visual Affinity Meters */}
                {heroItem.whyItWon && (
                  <div className="border-l-2 border-stone-900 pl-3.5 py-0.5 space-y-2.5 dark:border-stone-100">
                    <p className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${mutedText}`}>
                      Why it won
                    </p>
                    <p className="text-sm leading-relaxed text-stone-800 dark:text-stone-200">
                      {heroItem.whyItWon.summary}
                    </p>
                    <AffinityMeters breakdown={heroItem.whyItWon.breakdown} />
                    {heroItem.whyItWon.matchingTags?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {heroItem.whyItWon.matchingTags.map((tag) => (
                          <span key={tag} className={tagChip}>
                            {tag}
                          </span>
                        ))}
                        {heroItem.whyItWon.pacingFit && (
                          <span className={tagChip}>{heroItem.whyItWon.pacingFit}</span>
                        )}
                      </div>
                    )}
                    {heroItem.whyItWon.influencingVotes?.length > 0 && (
                      <ul className={`space-y-0.5 pt-0.5 text-xs ${mutedText}`}>
                        {heroItem.whyItWon.influencingVotes.map((v) => (
                          <li key={`${v.winnerId}-${v.loserId}`}>
                            • Picked{' '}
                            <span className="font-medium text-stone-900 dark:text-stone-100">
                              {v.winnerTitle}
                            </span>{' '}
                            over {v.loserTitle}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {isMultiplayer && <CompatibilityBars playerScores={heroItem.playerScores} you={you} />}

                {heroProviders.length > 0 ? (
                  <p className={`text-xs ${mutedText}`}>
                    Watch right now on{' '}
                    <span className="font-medium text-stone-900 dark:text-stone-100">
                      {heroProviders.map((p) => p.name).join(', ')}
                    </span>
                  </p>
                ) : heroMovie.providers?.hasRent ? (
                  <p className={`text-xs ${mutedText}`}>Available to rent or buy digitally</p>
                ) : null}

                <ActionRow
                  movie={heroMovie}
                  isSaved={savedIds.has(heroMovie.id)}
                  isBusy={busyMovieId === heroMovie.id}
                  trailerOpen={openTrailerId === heroMovie.id}
                  watchLinkBusy={watchLinkBusyId === heroMovie.id}
                  onToggleTrailer={handleToggleTrailer}
                  onOpenWatchLink={handleOpenWatchLink}
                  onToggleSave={onToggleSave}
                  onMarkSeen={onMarkSeen}
                  onReroll={onReroll}
                  onMoreLikeThis={onMoreLikeThis}
                  onDoubleFeature={onFetchDoubleFeature ? handleOpenDoubleFeature : null}
                  onGoldenVeto={onGoldenVeto}
                  onBoostStar={onBoostStar}
                  myFinalistVote={myFinalistVote}
                />

                {openTrailerId === heroMovie.id && (
                  <TrailerDrawer movie={heroMovie} trailerState={trailers[heroMovie.id]} />
                )}
              </div>
            </div>
          </div>

          {/* Perforated Taste Fingerprint Ticket Stub + "+3 Rounds" Deepen CTA */}
          {!isMultiplayer && (fingerprint?.length === 6 || (canExtend && onExtend)) && (
            <div className="ticket-tear bg-[#FAF6EE]/75 dark:bg-[#141210]/90 px-5 sm:px-7 py-5 flex flex-col md:flex-row items-center justify-between gap-5">
              {fingerprint?.length === 6 && (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <TasteFingerprint axes={fingerprint} variant="full" />
                  <div className="text-center sm:text-left max-w-xs space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                      {t('results.fingerprintTitle')}
                    </p>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>
                      {t('results.fingerprintHint')}
                    </p>
                  </div>
                </div>
              )}

              {canExtend && onExtend && (
                <button
                  type="button"
                  disabled={extendingBusy}
                  onClick={onExtend}
                  className={`${secondaryButton} shrink-0 px-4 py-2.5 text-xs cursor-pointer`}
                >
                  {extendingBusy ? (
                    <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Plus size={14} aria-hidden="true" />
                  )}
                  {extendingBusy ? t('results.extending') : t('results.extendBtn')}
                </button>
              )}
            </div>
          )}
        </motion.article>

        {/* RUNNERS-UP #2 & #3 — Editorial 2-Column Programme Grid */}
        {runnerUps.length > 0 && (
          <section aria-label={t('results.alsoOnProgramme')} className="space-y-3">
            <p className={`text-[11px] font-medium uppercase tracking-[0.14em] ${mutedText}`}>
              {t('results.alsoOnProgramme')}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {runnerUps.map((item, offset) => {
                const idx = offset + 1;
                const { movie, whyItWon } = item;
                const pct = isMultiplayer ? item.groupScore : item.matchPct;
                const streamProviders = [
                  ...(movie.providers?.flatrate || []),
                  ...(movie.providers?.free || []),
                ];

                return (
                  <motion.article
                    key={movie.id}
                    layout={!reduced}
                    layoutId={`pick-card-${movie.id}`}
                    transition={layoutTransition}
                    className="programme-card flex flex-col justify-between rounded-2xl p-4 sm:p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex gap-4 items-start">
                        <button
                          type="button"
                          onClick={() => setDetailMovie(movie)}
                          aria-label={`Open full details for ${movie.title}`}
                          className="w-24 shrink-0 aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none"
                        >
                          {movie.posterUrl ? (
                            <img
                              src={movie.posterUrl}
                              alt={`${movie.title} poster`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="grid h-full w-full place-items-center p-2 text-center font-serif text-xs text-stone-600">
                              {movie.title}
                            </div>
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className={`text-[11px] uppercase tracking-[0.1em] ${mutedText}`}>
                              Pick #{idx + 1}
                            </span>
                            <span className="font-serif text-2xl leading-none tabular-nums text-stone-900 dark:text-stone-50">
                              {pct}%
                            </span>
                          </div>
                          <h3 className="mt-0.5 font-serif text-2xl leading-snug text-stone-900 dark:text-stone-50">
                            <button
                              type="button"
                              onClick={() => setDetailMovie(movie)}
                              className="text-left hover:underline underline-offset-4 cursor-pointer"
                            >
                              {movie.title}
                            </button>
                          </h3>
                          <p className={`mt-0.5 text-xs ${mutedText}`}>
                            <span className="font-serif tabular-nums">{movie.year ?? '—'}</span>
                            {movie.runtime ? (
                              <>
                                {' · '}
                                <span className="font-serif tabular-nums">{movie.runtime}m</span>
                              </>
                            ) : null}
                            {movie.voteAverage ? (
                              <>
                                {' · '}
                                <span className="font-serif tabular-nums">★ {movie.voteAverage.toFixed(1)}</span>
                              </>
                            ) : null}
                          </p>
                          {movie.directors?.[0] && (
                            <p className={`mt-0.5 text-xs ${mutedText}`}>Dir. {movie.directors[0]}</p>
                          )}
                        </div>
                      </div>

                      {whyItWon && (
                        <div className="border-l-2 border-stone-300 pl-3 py-0.5 space-y-1.5 dark:border-stone-700">
                          <p className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                            {whyItWon.summary}
                          </p>
                          {whyItWon.matchingTags?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {whyItWon.matchingTags.slice(0, 3).map((tag) => (
                                <span key={tag} className={tagChip}>
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {isMultiplayer && <CompatibilityBars playerScores={item.playerScores} you={you} />}

                      {streamProviders.length > 0 && (
                        <p className={`text-xs ${mutedText}`}>
                          On{' '}
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            {streamProviders.map((p) => p.name).join(', ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <ActionRow
                        movie={movie}
                        isSaved={savedIds.has(movie.id)}
                        isBusy={busyMovieId === movie.id}
                        trailerOpen={openTrailerId === movie.id}
                        watchLinkBusy={watchLinkBusyId === movie.id}
                        onToggleTrailer={handleToggleTrailer}
                        onOpenWatchLink={handleOpenWatchLink}
                        onToggleSave={onToggleSave}
                        onMarkSeen={onMarkSeen}
                        onReroll={onReroll}
                        onMoreLikeThis={onMoreLikeThis}
                        onDoubleFeature={onFetchDoubleFeature ? handleOpenDoubleFeature : null}
                        onGoldenVeto={onGoldenVeto}
                        onBoostStar={onBoostStar}
                        myFinalistVote={myFinalistVote}
                        compact
                      />

                      {openTrailerId === movie.id && (
                        <TrailerDrawer movie={movie} trailerState={trailers[movie.id]} />
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>
        )}

        {/* Collapsible Solo Calibration Recap + Shareable Copy Bar */}
        <div className="flex flex-col items-center gap-3 pt-1">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {voteHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setRecapOpen((o) => !o)}
                aria-expanded={recapOpen}
                className={`${quietButton} text-xs cursor-pointer`}
              >
                {recapOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                {recapOpen ? t('results.hideChoices') : t('results.reviewChoices', { count: voteHistory.length })}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPicks}
              className={`${quietButton} text-xs cursor-pointer`}
            >
              {copiedSummary ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copiedSummary ? t('results.copiedPicks') : t('results.copyPicks')}
            </button>
            {onExportTicket && (
              <button
                type="button"
                onClick={onExportTicket}
                className={`${quietButton} text-xs text-tungsten cursor-pointer`}
              >
                <Download size={14} aria-hidden="true" />
                {t('results.exportTicket')}
              </button>
            )}
          </div>

          {recapOpen && voteHistory.length > 0 && (
            <ol className="programme-card w-full rounded-2xl p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {voteHistory.map((v) => (
                <li key={v.round} className="flex items-baseline gap-2">
                  <span className={`font-serif tabular-nums ${mutedText}`}>
                    {String(v.round).padStart(2, '0')}
                  </span>
                  {v.neither ? (
                    <span className={mutedText}>
                      Skipped {v.filmATitle} &amp; {v.filmBTitle}
                    </span>
                  ) : (
                    <span className="text-stone-800 dark:text-stone-200">
                      <strong>{v.winnerTitle}</strong>{' '}
                      <span className={mutedText}>over {v.loserTitle}</span>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Cinema Film Detail Modal */}
        <AnimatePresence>
          {detailMovie && (
            <FilmDetailModal
              movie={detailMovie}
              isSaved={savedIds.has(detailMovie.id)}
              trailerState={trailers[detailMovie.id]}
              trailerOpen={openTrailerId === detailMovie.id}
              watchLinkBusy={watchLinkBusyId === detailMovie.id}
              onToggleTrailer={handleToggleTrailer}
              onOpenWatchLink={handleOpenWatchLink}
              onToggleSave={onToggleSave}
              onClose={() => setDetailMovie(null)}
            />
          )}
        </AnimatePresence>
        {/* Double-Feature Screening Ticket Modal */}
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
    </LayoutGroup>
  );
}
