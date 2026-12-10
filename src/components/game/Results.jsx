import React, { useState } from 'react';
import { Download, LogOut, RotateCcw, Loader2, Trophy, Tv } from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import MatchBreakdown from '../MatchBreakdown';
import GroupChemistryCard from '../GroupChemistryCard';
import { useGame } from '../../game/useGame';
import { useLanguage } from '../../context/language';
import { errorMessage } from '../../game/errors';
import { exportScreeningTicketPNG } from '../../utils/exportTicket';
import { primaryButton, secondaryButton, quietButton, mutedText } from '../ui';

function tvLink(code) {
  const url = new URL(window.location.href);
  url.search = `?tv=${code}`;
  url.hash = '';
  return url.toString();
}

export default function Results({ savedIds, onToggleSave, region = 'US' }) {
  const {
    room,
    me,
    startCalibration,
    setConsensusMode,
    setSpotlight,
    setFinalistVote,
    excludeRoomMovie,
    leave,
  } = useGame();
  const [starting, setStarting] = useState(false);
  const [busyMovieId, setBusyMovieId] = useState(null);
  const [error, setError] = useState(null);
  const { t } = useLanguage();

  const isHost = me?.isHost;
  const host = room.players.find((p) => p.isHost);
  const consensus = room.consensus;
  const recommendations = consensus?.recommendations ?? [];

  async function again(roomMode = 'calibration') {
    setStarting(true);
    setError(null);
    const reply = await startCalibration({
      totalRounds: room.totalRounds,
      filters: room.filters,
      roomMode,
    });
    setStarting(false);
    if (!reply.ok) setError(reply.error);
  }

  async function handleModeChange(mode) {
    setError(null);
    const reply = await setConsensusMode(mode);
    if (!reply.ok) setError(reply.error);
  }

  async function handleToggleSpotlight(playerId) {
    setError(null);
    const reply = await setSpotlight(playerId);
    if (!reply.ok) setError(reply.error);
  }

  async function handleGoldenVeto(movieId) {
    setBusyMovieId(movieId);
    const current = room.myFinalistVote?.vetoId;
    await setFinalistVote({ vetoId: current === movieId ? null : movieId });
    setBusyMovieId(null);
  }

  async function handleBoostStar(movieId) {
    setBusyMovieId(movieId);
    const current = room.myFinalistVote?.boostId;
    await setFinalistVote({ boostId: current === movieId ? null : movieId });
    setBusyMovieId(null);
  }

  async function handleExclude(movieId, action) {
    setBusyMovieId(movieId);
    const reply = await excludeRoomMovie(movieId, action);
    setBusyMovieId(null);
    if (!reply.ok) setError(reply.error);
  }

  return (
    <div className="min-h-full ambient-bg flex flex-col">
      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={leave} className={`${quietButton} cursor-pointer`}>
          <LogOut size={16} aria-hidden="true" />
          {t('round.leave')}
        </button>
        <div className="flex items-center gap-1.5">
          <a
            href={tvLink(room.code)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${quietButton} cursor-pointer`}
          >
            <Tv size={15} aria-hidden="true" />
            <span className="hidden sm:inline">TV Mode</span>
          </a>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
        <div className="w-full max-w-4xl space-y-8">
          <div className="text-center space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
              {room.code} · {t('results.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
              {t('results.title')}
            </h1>
            <p className={`text-sm ${mutedText}`}>
              {room.players.length} {room.players.length === 1 ? 'player' : 'players'} ·{' '}
              {room.poolSize ? `${room.poolSize.toLocaleString()} films considered` : 'consensus ready'}
              {consensus?.vetoCount > 0 ? ` · ${consensus.vetoCount} Golden Veto used` : ''}
            </p>
          </div>

          {/* Overlaid Multi-Player Taste Fingerprint Radar + Group Chemistry + Host Spotlight */}
          {consensus?.chemistry && (
            <GroupChemistryCard
              chemistry={consensus.chemistry}
              spotlightPlayerId={room.spotlightPlayerId}
              isHost={Boolean(isHost)}
              onToggleSpotlight={handleToggleSpotlight}
            />
          )}

          <MatchBreakdown
            recommendations={recommendations}
            savedIds={savedIds}
            busyMovieId={busyMovieId}
            region={region}
            onMarkSeen={(id) => handleExclude(id, 'mark_seen')}
            onReroll={(id) => handleExclude(id, 'not_tonight')}
            onToggleSave={onToggleSave}
            onGoldenVeto={handleGoldenVeto}
            onBoostStar={handleBoostStar}
            myFinalistVote={room.myFinalistVote}
            onExportTicket={() =>
              exportScreeningTicketPNG({
                eyebrow: 'WATCH PARTY CONSENSUS',
                recommendations,
                chemistry: consensus?.chemistry,
                roomCode: room.code,
                isMultiplayer: true,
              })
            }
            isMultiplayer
            you={room.you}
            isHost={Boolean(isHost)}
            consensusMode={consensus?.mode || room.consensusMode || 'nash'}
            onChangeConsensusMode={handleModeChange}
          />

          <section className="flex flex-wrap justify-center gap-3 pt-2" aria-label="Recalibrate">
            <button
              type="button"
              onClick={() =>
                exportScreeningTicketPNG({
                  eyebrow: 'WATCH PARTY CONSENSUS',
                  recommendations,
                  chemistry: consensus?.chemistry,
                  roomCode: room.code,
                  isMultiplayer: true,
                })
              }
              className={`${secondaryButton} cursor-pointer`}
            >
              <Download size={16} aria-hidden="true" />
              {t('results.exportTicket')}
            </button>
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={() => again('calibration')}
                  disabled={starting}
                  className={`${primaryButton} cursor-pointer`}
                >
                  {starting ? (
                    <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <RotateCcw size={18} aria-hidden="true" />
                  )}
                  {starting ? 'Starting…' : 'Calibrate again'}
                </button>
                <button
                  type="button"
                  onClick={() => again('showdown')}
                  disabled={starting}
                  className={`${secondaryButton} cursor-pointer`}
                >
                  <Trophy size={16} aria-hidden="true" />
                  Run Group Showdown
                </button>
              </>
            ) : (
              <p className={`w-full text-center text-sm ${mutedText}`}>
                Waiting for {host?.name ?? 'the host'} to start another session…
              </p>
            )}
            {error && (
              <p role="alert" className="w-full text-center text-sm text-stone-700 dark:text-stone-300">
                {errorMessage(error)}
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="relative z-10 px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        Movie data and posters from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </div>
  );
}
