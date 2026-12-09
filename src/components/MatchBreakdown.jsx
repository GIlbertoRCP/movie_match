import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Compass,
  Copy,
  ExternalLink,
  EyeOff,
  Loader2,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { fetchMovieTrailer, fetchMovieWatchLink } from '../api/soloApi';
import { secondaryButton, quietButton, mutedText } from './ui';

const CONSENSUS_MODE_OPTIONS = [
  { id: 'nash', label: 'Balanced', hint: 'Nash Social Welfare — penalizes polarizing picks' },
  { id: 'egalitarian', label: 'No Vetoes', hint: 'Max-Min — lifts the lowest player score' },
  { id: 'wildcard', label: 'Wildcard', hint: 'Highest peak — rewards passionate favorites' },
];

function CompatibilityBars({ playerScores, you }) {
  if (!Array.isArray(playerScores) || playerScores.length === 0) return null;
  return (
    <div className="mt-3 space-y-1.5 border-t border-stone-200 pt-3 dark:border-stone-800">
      <p className={`text-[11px] uppercase tracking-[0.06em] ${mutedText}`}>Room compatibility</p>
      {playerScores.map((ps) => {
        const isYou = ps.playerId === you;
        return (
          <div key={ps.playerId} className="flex items-center gap-2.5 text-xs">
            <span className={`w-20 truncate ${isYou ? 'font-semibold text-stone-900 dark:text-stone-100' : mutedText}`}>
              {isYou ? `${ps.name} (you)` : ps.name}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
              <div
                className="h-full rounded-full bg-stone-900 transition-[width] duration-300 motion-reduce:transition-none dark:bg-stone-100"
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

export default function MatchBreakdown({
  recommendations = [],
  savedIds = new Set(),
  busyMovieId = null,
  region = 'US',
  onMarkSeen,
  onReroll,
  onToggleSave,
  onMoreLikeThis = null,
  // Optional multiplayer consensus props
  isMultiplayer = false,
  you = null,
  isHost = false,
  consensusMode = 'nash',
  onChangeConsensusMode = null,
}) {
  const [trailers, setTrailers] = useState({}); // movieId -> { loading, key, name, missing }
  const [openTrailerId, setOpenTrailerId] = useState(null);
  const [watchLinkBusyId, setWatchLinkBusyId] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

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
      <div className="rounded-2xl border border-stone-300 p-8 text-center dark:border-stone-700">
        <h2 className="font-serif text-2xl text-stone-900 dark:text-stone-50">
          You&apos;ve cleared the pool
        </h2>
        <p className={`mt-2 text-sm ${mutedText}`}>
          No remaining unwatched films match the current filters. Start a fresh calibration or relax a filter.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Optional Live Multiplayer Consensus Mode Switcher */}
      {isMultiplayer && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-stone-300 bg-white/50 p-3.5 dark:border-stone-700 dark:bg-stone-900/40">
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-stone-100">Consensus rule</p>
            <p className={`text-xs ${mutedText}`}>
              {CONSENSUS_MODE_OPTIONS.find((o) => o.id === consensusMode)?.hint}
            </p>
          </div>
          <div
            className="flex rounded-xl border border-stone-300 p-1 dark:border-stone-700"
            role="radiogroup"
            aria-label="Consensus mode"
          >
            {CONSENSUS_MODE_OPTIONS.map((opt) => {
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

      {/* Top 3 Ranked Cards */}
      <ol className="space-y-5" aria-label="Top 3 film recommendations">
        {recommendations.map((item, idx) => {
          const { movie, whyItWon } = item;
          const pct = isMultiplayer ? item.groupScore : item.matchPct;
          const isSaved = savedIds.has(movie.id);
          const isHero = idx === 0;
          const isBusy = busyMovieId === movie.id;
          const streamProviders = [...(movie.providers?.flatrate || []), ...(movie.providers?.free || [])];

          return (
            <li
              key={movie.id}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                isHero
                  ? 'border-stone-900 bg-white/75 dark:border-stone-200 dark:bg-stone-900/65'
                  : 'border-stone-300 bg-white/50 dark:border-stone-700 dark:bg-stone-900/40'
              }`}
            >
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                {/* Poster (the lifted object) */}
                <div
                  className={`shrink-0 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 shadow-[0_18px_40px_-18px_rgba(28,25,23,0.45)] ${
                    isHero ? 'w-32 sm:w-36 aspect-[2/3]' : 'w-24 sm:w-28 aspect-[2/3]'
                  }`}
                >
                  {movie.posterUrl ? (
                    <img
                      src={movie.posterUrl}
                      alt={`${movie.title} poster`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center p-2 text-center font-serif text-sm text-stone-600">
                      {movie.title}
                    </div>
                  )}
                </div>

                {/* Details + Why It Won */}
                <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className={`text-xs uppercase tracking-[0.06em] ${mutedText}`}>
                          {idx === 0 ? 'Top pick' : `Pick #${idx + 1}`}
                        </span>
                        <h2 className="font-serif text-2xl sm:text-3xl leading-tight text-stone-900 dark:text-stone-50">
                          {movie.title}
                        </h2>
                        <p className={`mt-0.5 text-sm ${mutedText}`}>
                          <span className="font-serif tabular-nums">{movie.year ?? '—'}</span>
                          {movie.runtime ? (
                            <>
                              {' · '}
                              <span className="font-serif tabular-nums">{movie.runtime}m</span>
                            </>
                          ) : null}
                          {movie.directors?.[0] ? ` · ${movie.directors[0]}` : ''}
                        </p>
                      </div>

                      {/* Match % in Newsreader tabular numerals */}
                      <div className="shrink-0 text-right">
                        <p className="font-serif text-3xl leading-none tabular-nums text-stone-900 dark:text-stone-50">
                          {pct}%
                        </p>
                        <p className={`mt-0.5 text-[11px] ${mutedText}`}>
                          {isMultiplayer ? 'group fit' : 'match'}
                        </p>
                      </div>
                    </div>

                    {movie.overview && (
                      <p className="mt-2.5 text-sm leading-relaxed text-stone-700 dark:text-stone-300 line-clamp-3">
                        {movie.overview}
                      </p>
                    )}

                    {/* Why It Won breakdown */}
                    {whyItWon && (
                      <div className="mt-3 rounded-xl border border-stone-200 bg-stone-100/50 p-3 space-y-2 dark:border-stone-800 dark:bg-stone-950/40">
                        <p className="text-xs font-medium text-stone-900 dark:text-stone-100">
                          Why it won
                        </p>
                        <p className={`text-xs leading-relaxed ${mutedText}`}>{whyItWon.summary}</p>
                        {whyItWon.matchingTags?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {whyItWon.matchingTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-stone-300 px-2 py-0.5 text-[11px] text-stone-700 dark:border-stone-700 dark:text-stone-300"
                              >
                                {tag}
                              </span>
                            ))}
                            {whyItWon.pacingFit && (
                              <span className="rounded-full border border-stone-300 px-2 py-0.5 text-[11px] text-stone-600 dark:border-stone-700 dark:text-stone-400">
                                {whyItWon.pacingFit}
                              </span>
                            )}
                          </div>
                        )}
                        {whyItWon.influencingVotes?.length > 0 && (
                          <ul className={`space-y-0.5 text-[11px] ${mutedText}`}>
                            {whyItWon.influencingVotes.map((v) => (
                              <li key={`${v.winnerId}-${v.loserId}`}>
                                • Chose <span className="text-stone-800 dark:text-stone-200">{v.winnerTitle}</span> over{' '}
                                {v.loserTitle}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* Multiplayer per-player compatibility bars */}
                    {isMultiplayer && (
                      <CompatibilityBars playerScores={item.playerScores} you={you} />
                    )}

                    {/* Playable right now */}
                    {streamProviders.length > 0 ? (
                      <p className={`mt-2.5 text-xs ${mutedText}`}>
                        Watch now on{' '}
                        <span className="font-medium text-stone-800 dark:text-stone-200">
                          {streamProviders.map((p) => p.name).join(', ')}
                        </span>
                      </p>
                    ) : movie.providers?.hasRent ? (
                      <p className={`mt-2.5 text-xs ${mutedText}`}>Available to rent or buy digitally</p>
                    ) : null}
                  </div>

                  {/* Direct actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleTrailer(movie.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
                        openTrailerId === movie.id
                          ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                          : 'border border-stone-300 text-stone-800 hover:bg-stone-200/60 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      {openTrailerId === movie.id ? (
                        <X size={14} aria-hidden="true" />
                      ) : (
                        <Play size={14} aria-hidden="true" />
                      )}
                      {openTrailerId === movie.id ? 'Hide trailer' : 'Trailer'}
                    </button>

                    <button
                      type="button"
                      disabled={watchLinkBusyId === movie.id}
                      onClick={() => handleOpenWatchLink(movie)}
                      className={`${secondaryButton} py-2 px-3.5 text-xs cursor-pointer`}
                    >
                      {watchLinkBusyId === movie.id ? (
                        <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <ExternalLink size={14} aria-hidden="true" />
                      )}
                      Where to watch
                    </button>

                    {onToggleSave && (
                      <button
                        type="button"
                        onClick={() => onToggleSave(movie)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
                          isSaved
                            ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                            : 'border border-stone-300 text-stone-800 hover:bg-stone-200/60 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800/60'
                        }`}
                      >
                        {isSaved ? <Check size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                        {isSaved ? 'Saved' : 'Save to list'}
                      </button>
                    )}

                    {onMarkSeen && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onMarkSeen(movie.id)}
                        className={`${secondaryButton} py-2 px-3.5 text-xs cursor-pointer`}
                      >
                        <EyeOff size={14} aria-hidden="true" />
                        Mark seen
                      </button>
                    )}

                    {onReroll && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReroll(movie.id)}
                        className={`${quietButton} text-xs cursor-pointer`}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        Not tonight (reroll)
                      </button>
                    )}

                    {onMoreLikeThis && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onMoreLikeThis(movie)}
                        className={`${quietButton} text-xs cursor-pointer`}
                      >
                        <Compass size={14} aria-hidden="true" />
                        More like this
                      </button>
                    )}
                  </div>

                  {/* Inline expandable trailer frame */}
                  {openTrailerId === movie.id && (
                    <div className="mt-2 overflow-hidden rounded-xl border border-stone-300 bg-stone-950 dark:border-stone-700">
                      {trailers[movie.id]?.loading ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-xs text-stone-300">
                          <Loader2 size={16} className="animate-spin motion-reduce:animate-none" />
                          Loading official trailer…
                        </div>
                      ) : trailers[movie.id]?.key ? (
                        <div className="aspect-video w-full">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${trailers[movie.id].key}?rel=0`}
                            title={`${movie.title} — ${trailers[movie.id].name}`}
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
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Shareable Top-3 Summary Copy Bar */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleCopyPicks}
          className={`${quietButton} text-xs cursor-pointer`}
        >
          {copiedSummary ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {copiedSummary ? 'Copied top 3 picks' : 'Copy tonight’s top 3 picks'}
        </button>
      </div>
    </div>
  );
}
