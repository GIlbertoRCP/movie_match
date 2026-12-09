import React, { useState } from 'react';
import { LogOut, RotateCcw, Loader2 } from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import MatchBreakdown from '../MatchBreakdown';
import { useGame } from '../../game/GameContext';
import { errorMessage } from '../../game/errors';
import { primaryButton, quietButton, mutedText } from '../ui';

export default function Results({ savedIds, onToggleSave, region = 'US' }) {
  const { room, me, startCalibration, setConsensusMode, excludeRoomMovie, leave } = useGame();
  const [starting, setStarting] = useState(false);
  const [busyMovieId, setBusyMovieId] = useState(null);
  const [error, setError] = useState(null);

  const isHost = me?.isHost;
  const host = room.players.find((p) => p.isHost);
  const consensus = room.consensus;
  const recommendations = consensus?.recommendations ?? [];

  async function again() {
    setStarting(true);
    setError(null);
    const reply = await startCalibration({
      totalRounds: room.totalRounds,
      filters: room.filters,
    });
    setStarting(false);
    if (!reply.ok) setError(reply.error);
  }

  async function handleModeChange(mode) {
    setError(null);
    const reply = await setConsensusMode(mode);
    if (!reply.ok) setError(reply.error);
  }

  async function handleExclude(movieId, action) {
    setBusyMovieId(movieId);
    const reply = await excludeRoomMovie(movieId, action);
    setBusyMovieId(null);
    if (!reply.ok) setError(reply.error);
  }

  return (
    <div className="min-h-full ambient-bg flex flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={leave} className={quietButton}>
          <LogOut size={16} aria-hidden="true" />
          Leave room
        </button>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
        <div className="w-full max-w-3xl space-y-8">
          <div className="text-center">
            <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
              Tonight&apos;s group picks
            </h1>
            <p className={`mt-2 text-sm ${mutedText}`}>
              Room {room.code} · {room.players.length}{' '}
              {room.players.length === 1 ? 'player' : 'players'} ·{' '}
              {room.poolSize ? `${room.poolSize.toLocaleString()} films considered` : 'consensus ready'}
            </p>
          </div>

          <MatchBreakdown
            recommendations={recommendations}
            savedIds={savedIds}
            busyMovieId={busyMovieId}
            region={region}
            onMarkSeen={(id) => handleExclude(id, 'mark_seen')}
            onReroll={(id) => handleExclude(id, 'not_tonight')}
            onToggleSave={onToggleSave}
            isMultiplayer
            you={room.you}
            isHost={isHost}
            consensusMode={consensus?.mode || room.consensusMode || 'nash'}
            onChangeConsensusMode={handleModeChange}
          />

          <section className="mx-auto max-w-sm space-y-3 pt-2" aria-label="Recalibrate">
            {isHost ? (
              <button
                type="button"
                onClick={again}
                disabled={starting}
                className={`${primaryButton} w-full cursor-pointer`}
              >
                {starting ? (
                  <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <RotateCcw size={18} aria-hidden="true" />
                )}
                {starting ? 'Starting fresh calibration…' : 'Calibrate again'}
              </button>
            ) : (
              <p className={`text-center text-sm ${mutedText}`}>
                Waiting for {host?.name ?? 'the host'} to start another session…
              </p>
            )}
            {error && (
              <p role="alert" className="text-center text-sm text-stone-700 dark:text-stone-300">
                {errorMessage(error)}
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        Movie data and posters from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </div>
  );
}
