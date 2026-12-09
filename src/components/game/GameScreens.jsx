import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw, Users, WifiOff } from 'lucide-react';
import { useGame } from '../../game/useGame';
import { useVisualViewport } from '../../game/useVisualViewport';
import {
  fetchPoolCount,
  fetchProviders,
  fetchShowcase,
  fetchSimilarMovies,
  readPreferredProviders,
  readRegion,
  readSavedMovies,
  readSeenIds,
  startSoloCalibration,
  submitSoloAction,
  submitSoloVote,
  undoSoloVote,
  writePreferredProviders,
  writeRegion,
  writeSavedMovies,
  writeSeenIds,
} from '../../api/soloApi';
import HomeScreen from '../HomeScreen';
import PairwiseRound from '../PairwiseRound';
import MatchBreakdown from '../MatchBreakdown';
import ThemeToggle from '../ThemeToggle';
import Lobby from './Lobby';
import Results from './Results';
import { primaryButton, secondaryButton, quietButton, tagChip, mutedText } from '../ui';

function ReconnectingBanner() {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 bg-stone-900 px-4 py-2 text-center text-sm text-stone-50 dark:bg-stone-100 dark:text-stone-900"
    >
      <WifiOff size={16} aria-hidden="true" />
      Connection lost. Reconnecting; your seat is kept for 30 seconds.
    </div>
  );
}

const DEFAULT_FILTERS = {
  providers: [],
  includeFree: false,
  includeRent: false,
  maxRuntime: null,
  decades: [],
  watchlistIds: [],
  moodPreset: null,
  localMode: 'off',
  discovery: 'balanced',
  totalRounds: 6,
};

// Unified router for both Solo-First Mode (default) and Optional Multiplayer Rooms.
export default function GameScreens() {
  const {
    room,
    me,
    connected,
    resuming,
    submitRoomVote,
    undoRoomVote,
    computeNow,
    leave,
  } = useGame();
  const viewport = useVisualViewport();

  // Catalog metadata (providers, mood presets, decades, localMedia status)
  const [meta, setMeta] = useState(null);
  const [showcaseFilms, setShowcaseFilms] = useState([]);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    providers: readPreferredProviders(),
  }));
  const [watchlistInfo, setWatchlistInfo] = useState(null);
  const [livePoolSize, setLivePoolSize] = useState(null);
  const [region, setRegion] = useState(readRegion);
  const [openMultiOnHome, setOpenMultiOnHome] = useState(false);

  // Local saved & seen persistence
  const [savedMovies, setSavedMovies] = useState(readSavedMovies);
  const [seenIds, setSeenIds] = useState(readSeenIds);
  const savedIds = useMemo(() => new Set(savedMovies.map((m) => m.id)), [savedMovies]);

  // Solo session state
  const [solo, setSolo] = useState(null); // { sessionId, round, totalRounds, calibrationStage, poolSize, done, pair, recommendations }
  const [soloBusy, setSoloBusy] = useState(false);
  const [soloActionBusyId, setSoloActionBusyId] = useState(null);
  const [soloError, setSoloError] = useState(null);
  const [roomVoteBusy, setRoomVoteBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchShowcase(9, filters.moodPreset || null)
      .then((data) => {
        if (active && Array.isArray(data.films)) setShowcaseFilms(data.films);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filters.moodPreset]);

  useEffect(() => {
    let active = true;
    fetchProviders(region)
      .then((data) => {
        if (active) setMeta(data);
      })
      .catch(() => {
        // Fallback silently; server cold-start banner handles waking state.
      });
    return () => {
      active = false;
    };
  }, [region]);

  const handleChangeRegion = useCallback((nextRegion) => {
    setRegion(nextRegion);
    writeRegion(nextRegion);
  }, []);

  // Live pool preview count as filters or seen list change (debounced 120ms).
  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      fetchPoolCount({ filters, moodPreset: filters.moodPreset, seenIds })
        .then((res) => {
          if (active && typeof res.poolSize === 'number') setLivePoolSize(res.poolSize);
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [filters, seenIds]);

  const handleChangeFilters = useCallback((next) => {
    setFilters(next);
    if (Array.isArray(next.providers)) writePreferredProviders(next.providers);
  }, []);

  const handleToggleSave = useCallback((movie) => {
    setSavedMovies((prev) => {
      const exists = prev.some((m) => m.id === movie.id);
      const next = exists
        ? prev.filter((m) => m.id !== movie.id)
        : [
            {
              id: movie.id,
              title: movie.title,
              year: movie.year,
              runtime: movie.runtime,
              posterUrl: movie.posterUrl,
            },
            ...prev,
          ];
      writeSavedMovies(next);
      return next;
    });
  }, []);

  const handleRemoveSaved = useCallback((movieId) => {
    setSavedMovies((prev) => {
      const next = prev.filter((m) => m.id !== movieId);
      writeSavedMovies(next);
      return next;
    });
  }, []);

  const handleClearSeen = useCallback(() => {
    setSeenIds([]);
    writeSeenIds([]);
  }, []);

  const handleStartSolo = useCallback(async () => {
    setSoloBusy(true);
    setSoloError(null);
    try {
      const res = await startSoloCalibration({
        filters,
        moodPreset: filters.moodPreset,
        totalRounds: filters.totalRounds || 6,
        seenIds,
      });
      setSolo(res);
    } catch (err) {
      setSoloError(err.code || err.message || 'bad_request');
    } finally {
      setSoloBusy(false);
    }
  }, [filters, seenIds]);

  const handleStartSavedList = useCallback(
    async (savedMovieIds) => {
      setSoloBusy(true);
      setSoloError(null);
      try {
        const res = await startSoloCalibration({
          filters: { ...DEFAULT_FILTERS, watchlistIds: savedMovieIds, totalRounds: filters.totalRounds || 6 },
          moodPreset: null,
          totalRounds: filters.totalRounds || 6,
          seenIds: [],
        });
        setSolo(res);
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [filters.totalRounds]
  );

  const handleSoloVote = useCallback(
    async ({ winnerId, loserId, neither }) => {
      if (!solo?.sessionId || soloBusy) return;
      setSoloBusy(true);
      setSoloError(null);
      try {
        const res = await submitSoloVote({
          sessionId: solo.sessionId,
          winnerId,
          loserId,
          neither,
        });
        setSolo(res);
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [solo, soloBusy]
  );

  const handleSoloUndo = useCallback(async () => {
    if (!solo?.sessionId || soloBusy) return;
    setSoloBusy(true);
    setSoloError(null);
    try {
      const res = await undoSoloVote({ sessionId: solo.sessionId });
      setSolo(res);
    } catch (err) {
      setSoloError(err.code || err.message || 'bad_request');
    } finally {
      setSoloBusy(false);
    }
  }, [solo, soloBusy]);

  const handleSoloMoreLikeThis = useCallback(
    async (movie) => {
      setSoloActionBusyId(movie.id);
      setSoloError(null);
      try {
        const res = await fetchSimilarMovies({ movieId: movie.id, filters, seenIds });
        setSolo((prev) =>
          prev
            ? {
                ...prev,
                recommendations: res.recommendations,
                pivotTitle: res.seedTitle || movie.title,
              }
            : prev
        );
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloActionBusyId(null);
      }
    },
    [filters, seenIds]
  );

  const handleSoloAction = useCallback(
    async (action, movieId) => {
      if (!solo?.sessionId) return;
      setSoloActionBusyId(movieId);
      if (action === 'mark_seen') {
        setSeenIds((prev) => {
          const next = [...new Set([...prev, movieId])];
          writeSeenIds(next);
          return next;
        });
      }
      try {
        const res = await submitSoloAction({ sessionId: solo.sessionId, action, movieId });
        setSolo((prev) => (prev ? { ...prev, recommendations: res.recommendations } : prev));
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloActionBusyId(null);
      }
    },
    [solo]
  );

  const handleRoomVote = useCallback(
    async ({ winnerId, loserId, neither }) => {
      if (roomVoteBusy) return;
      setRoomVoteBusy(true);
      await submitRoomVote({ winnerId, loserId, neither });
      setRoomVoteBusy(false);
    },
    [roomVoteBusy, submitRoomVote]
  );

  const handleRoomUndo = useCallback(async () => {
    if (roomVoteBusy) return;
    setRoomVoteBusy(true);
    await undoRoomVote();
    setRoomVoteBusy(false);
  }, [roomVoteBusy, undoRoomVote]);

  // --- Multiplayer room takes precedence when active ---
  if (room) {
    let screen;
    if (room.phase === 'lobby') {
      screen = <Lobby meta={meta} />;
    } else if (room.phase === 'consensus') {
      screen = <Results savedIds={savedIds} onToggleSave={handleToggleSave} region={region} />;
    } else {
      const calib = room.calibration;
      screen = (
        <PairwiseRound
          round={calib?.round ?? 1}
          totalRounds={calib?.totalRounds ?? room.totalRounds ?? 6}
          calibrationStage={calib?.calibrationStage ?? 'coarse'}
          poolSize={room.poolSize}
          pair={calib?.pair ?? null}
          tasteSignal={calib?.tasteSignal ?? null}
          busy={roomVoteBusy}
          canUndo={Boolean(calib?.canUndo)}
          onVote={handleRoomVote}
          onUndo={handleRoomUndo}
          onLeave={leave}
          leaveLabel="Leave"
          players={room.players}
          you={room.you}
          isHost={Boolean(me?.isHost)}
          onComputeNow={computeNow}
          waitingForOthers={Boolean(calib?.finished)}
        />
      );
    }

    return (
      <div
        className="group/app fixed inset-x-0 flex flex-col"
        style={{ top: viewport.top, height: viewport.height }}
      >
        {!connected && <ReconnectingBanner />}
        <div className="min-h-0 flex-1 overflow-y-auto">{screen}</div>
      </div>
    );
  }

  // Reclaiming a saved multiplayer seat on reload
  if (resuming && connected) {
    return <div className="min-h-dvh ambient-bg" aria-busy="true" />;
  }

  // --- Solo Calibration Round ---
  if (solo && !solo.done) {
    return (
      <PairwiseRound
        round={solo.round}
        totalRounds={solo.totalRounds}
        calibrationStage={solo.calibrationStage}
        poolSize={solo.poolSize}
        pair={solo.pair}
        tasteSignal={solo.tasteSignal ?? null}
        busy={soloBusy}
        canUndo={Boolean(solo.canUndo)}
        onVote={handleSoloVote}
        onUndo={handleSoloUndo}
        onLeave={() => {
          setSolo(null);
          setSoloError(null);
        }}
        leaveLabel="Filters"
      />
    );
  }

  // --- Solo Results Breakdown ---
  if (solo && solo.done) {
    const tasteTags = [
      ...new Set(
        (solo.recommendations || []).flatMap((r) => r.whyItWon?.matchingTags || [])
      ),
    ].slice(0, 5);

    return (
      <div className="min-h-dvh ambient-bg flex flex-col">
        <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSolo(null);
              setSoloError(null);
              setOpenMultiOnHome(false);
            }}
            className={`${quietButton} cursor-pointer`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Adjust filters
          </button>
          <ThemeToggle />
        </header>

        <main className="flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
          <div className="w-full max-w-4xl space-y-8">
            <div className="text-center">
              <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
                {solo.pivotTitle ? `More like ${solo.pivotTitle}` : 'Tonight’s top picks'}
              </h1>
              <p className={`mt-2 text-sm ${mutedText}`}>
                {solo.pivotTitle
                  ? 'Nearest semantic neighbors from your filtered catalog.'
                  : (
                    <>
                      Converged from {solo.poolSize?.toLocaleString() ?? 'curated'} watchable films in{' '}
                      <span className="font-serif tabular-nums">{solo.totalRounds}</span> rounds.
                    </>
                  )}
              </p>
              {tasteTags.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Inferred taste signal">
                  <span className={`self-center text-xs mr-1 ${mutedText}`}>Taste signal:</span>
                  {tasteTags.map((tag) => (
                    <span key={tag} className={tagChip}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <MatchBreakdown
              recommendations={solo.recommendations}
              savedIds={savedIds}
              busyMovieId={soloActionBusyId}
              region={region}
              voteHistory={solo.tasteSignal?.voteHistory ?? []}
              onMarkSeen={(id) => handleSoloAction('mark_seen', id)}
              onReroll={(id) => handleSoloAction('not_tonight', id)}
              onToggleSave={handleToggleSave}
              onMoreLikeThis={handleSoloMoreLikeThis}
            />

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={soloBusy}
                onClick={handleStartSolo}
                className={`${primaryButton} cursor-pointer`}
              >
                <RotateCcw size={18} aria-hidden="true" />
                Run a fresh calibration
              </button>
              <button
                type="button"
                onClick={() => {
                  setSolo(null);
                  setSoloError(null);
                  setOpenMultiOnHome(true);
                }}
                className={`${secondaryButton} cursor-pointer`}
              >
                <Users size={18} aria-hidden="true" />
                Watch with someone
              </button>
            </div>
          </div>
        </main>

        <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
          Movie data and posters from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
        </footer>
      </div>
    );
  }

  // --- Solo-First Default Front Door ---
  return (
    <HomeScreen
      meta={meta}
      showcaseFilms={showcaseFilms}
      filters={filters}
      onChangeFilters={handleChangeFilters}
      watchlistInfo={watchlistInfo}
      onWatchlistChange={setWatchlistInfo}
      livePoolSize={livePoolSize}
      region={region}
      onChangeRegion={handleChangeRegion}
      initialMultiOpen={openMultiOnHome}
      onStartSolo={handleStartSolo}
      onStartSavedList={handleStartSavedList}
      soloStarting={soloBusy}
      soloError={soloError}
      savedMovies={savedMovies}
      onRemoveSaved={handleRemoveSaved}
      seenCount={seenIds.length}
      onClearSeen={handleClearSeen}
    />
  );
}
