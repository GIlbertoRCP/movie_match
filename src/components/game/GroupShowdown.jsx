import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  Check,
  ExternalLink,
  FastForward,
  LogOut,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import LobbyCard3D from '../LobbyCard3D';
import { useGame } from '../../game/useGame';
import { fetchMovieWatchLink } from '../../api/soloApi';
import { cinemaAudio } from '../../utils/cinemaFx';
import { primaryButton, quietButton, secondaryButton, tagChip, tungstenButton, mutedText } from '../ui';

const STAGE_TITLES = {
  4: 'Quarterfinal',
  2: 'Semifinal',
  1: 'Championship Final',
};

// Synchronized 8-Film Live Group Showdown Bracket over WebSockets.
// All players vote secretly on the exact same head-to-head matchup simultaneously.
export default function GroupShowdown({ savedIds = new Set(), onToggleSave = null, region = 'US' }) {
  const { room, me, submitBracketVote, advanceBracket, startCalibration, leave } = useGame();
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();

  const sd = room.showdown;
  if (!sd) return null;

  const isHost = Boolean(me?.isHost);
  const connectedPlayers = room.players.filter((p) => p.connected);
  const votedSet = new Set(sd.votedPlayerIds || []);
  const myVote = sd.myVote;

  async function castVote(filmId) {
    if (busy || sd.champion) return;
    cinemaAudio.shutterClick(860);
    setBusy(true);
    await submitBracketVote(filmId);
    setBusy(false);
  }

  async function handleAdvance() {
    if (busy) return;
    setBusy(true);
    await advanceBracket();
    setBusy(false);
  }

  async function handleOpenWatch(movie) {
    try {
      const link = await fetchMovieWatchLink(movie.id, region);
      window.open(
        link || `https://www.themoviedb.org/movie/${movie.id}/watch?locale=${region}`,
        '_blank',
        'noopener,noreferrer'
      );
    } catch {
      window.open(`https://www.themoviedb.org/movie/${movie.id}/watch`, '_blank', 'noopener,noreferrer');
    }
  }

  // --- GROUP SHOWDOWN CHAMPION ---
  if (sd.champion) {
    const champ = sd.champion;
    const providers = [...(champ.providers?.flatrate || []), ...(champ.providers?.free || [])];
    return (
      <div className="min-h-full ambient-bg flex flex-col">
        <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
          <button type="button" onClick={leave} className={`${quietButton} cursor-pointer`}>
            <LogOut size={16} aria-hidden="true" />
            Leave room
          </button>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
          <div className="w-full max-w-3xl space-y-6">
            <div className="text-center space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                <Trophy size={13} aria-hidden="true" />
                Room {room.code} · Group Showdown Champion
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
                The room has spoken
              </h1>
            </div>

            <motion.article
              initial={reduced ? false : { opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="programme-card film-gate overflow-hidden rounded-3xl"
            >
              {champ.backdropUrl && (
                <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-stone-900">
                  <img src={champ.backdropUrl} alt="" className="h-full w-full object-cover opacity-90" />
                  <div className="absolute inset-0 bg-gradient-to-t from-white via-white/30 to-transparent dark:from-[#1A1816] dark:via-[#1A1816]/40" />
                </div>
              )}
              <div className={`p-5 sm:p-7 ${champ.backdropUrl ? '-mt-20 relative z-10' : ''}`}>
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  <div className="w-32 sm:w-40 shrink-0 aspect-[2/3] overflow-hidden rounded-2xl bg-stone-200 dark:bg-stone-800 poster-lift ring-4 ring-white dark:ring-[#1A1816]">
                    {champ.posterUrl && (
                      <img src={champ.posterUrl} alt={champ.title} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-3 sm:pt-12">
                    <h2 className="font-serif text-3xl sm:text-4xl text-stone-900 dark:text-stone-50">
                      {champ.title}
                    </h2>
                    <p className={`text-sm ${mutedText}`}>
                      {champ.year ?? '—'}
                      {champ.runtime ? ` · ${champ.runtime}m` : ''}
                      {champ.voteAverage ? ` · ★ ${champ.voteAverage.toFixed(1)}` : ''}
                      {champ.directors?.[0] ? ` · Dir. ${champ.directors[0]}` : ''}
                    </p>
                    {champ.overview && (
                      <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                        {champ.overview}
                      </p>
                    )}
                    {providers.length > 0 && (
                      <p className={`text-xs ${mutedText}`}>
                        Streaming on <strong className="text-stone-900 dark:text-stone-100">{providers.map((p) => p.name).join(', ')}</strong>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenWatch(champ)}
                        className={`${tungstenButton} px-4 py-2 text-xs cursor-pointer`}
                      >
                        <ExternalLink size={13} /> Where to watch
                      </button>
                      {onToggleSave && (
                        <button
                          type="button"
                          onClick={() => onToggleSave(champ)}
                          className={`${secondaryButton} px-4 py-2 text-xs cursor-pointer`}
                        >
                          {savedIds.has(champ.id) ? <Check size={13} /> : <Bookmark size={13} />}
                          {savedIds.has(champ.id) ? 'Saved' : 'Save'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {sd.history?.length > 0 && (
                <div className="ticket-tear bg-[#FAF6EE]/80 dark:bg-[#141210]/90 px-6 py-4 space-y-2">
                  <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${mutedText}`}>
                    Tournament vote splits
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sd.history.map((h) => (
                      <span key={h.matchNumber} className={tagChip}>
                        {h.winner.title} ({Math.max(h.votesA, h.votesB)}–{Math.min(h.votesA, h.votesB)})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </motion.article>

            {isHost && (
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startCalibration({ roomMode: 'showdown', filters: room.filters })}
                  className={`${primaryButton} cursor-pointer`}
                >
                  <RotateCcw size={16} /> New Group Showdown
                </button>
                <button
                  type="button"
                  onClick={() => startCalibration({ roomMode: 'calibration', filters: room.filters })}
                  className={`${secondaryButton} cursor-pointer`}
                >
                  Switch to Parallel Consensus
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  const [filmA, filmB] = sd.pair || [];
  const lastMatch = sd.history?.length ? sd.history[sd.history.length - 1] : null;
  const stageTitle = STAGE_TITLES[sd.stageSize] || 'Matchup';

  return (
    <div className="min-h-full ambient-bg flex flex-col">
      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={leave} className={`${quietButton} cursor-pointer`}>
          <LogOut size={16} aria-hidden="true" />
          Leave
        </button>

        <div className="text-center">
          <p className="text-xs font-medium text-tungsten">
            {stageTitle} · Match {sd.matchNumber} of {sd.totalMatches}
          </p>
          <p className={`text-[11px] tabular-nums ${mutedText}`}>
            Room {room.code} · {votedSet.size}/{connectedPlayers.length} locked in
          </p>
        </div>

        <ThemeToggle />
      </header>

      {/* Live Ballot Status Chips */}
      <div className="relative z-10 mx-auto mt-3 flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {room.players.map((p) => {
            const locked = votedSet.has(p.id);
            return (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs border ${
                  locked
                    ? 'border-tungsten bg-tungsten-soft text-tungsten font-medium'
                    : 'border-[#E5DFD4] bg-white/60 text-stone-600 dark:border-[#2B2723] dark:bg-[#1A1816] dark:text-stone-400'
                }`}
              >
                {locked ? <Check size={11} aria-hidden="true" /> : <Users size={11} aria-hidden="true" />}
                {p.name}
              </span>
            );
          })}
        </div>
        {isHost && (
          <button
            type="button"
            disabled={busy}
            onClick={handleAdvance}
            className={`${secondaryButton} px-3 py-1.5 text-xs cursor-pointer`}
          >
            <FastForward size={13} aria-hidden="true" />
            Advance now
          </button>
        )}
      </div>

      {/* Previous Matchup Split Flash */}
      {lastMatch && (
        <p className={`relative z-10 mt-2 text-center text-xs ${mutedText}`}>
          Previous: <strong className="text-stone-900 dark:text-stone-100">{lastMatch.winner.title}</strong> advanced over{' '}
          {lastMatch.loser.title} ({Math.max(lastMatch.votesA, lastMatch.votesB)}–{Math.min(lastMatch.votesA, lastMatch.votesB)}
          {lastMatch.tied ? ' · tiebreak' : ''})
        </p>
      )}

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-3 py-4 sm:px-6">
        {filmA && filmB && (
          <div className="space-y-4">
            <div className="text-center">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                <Sparkles size={12} aria-hidden="true" />
                Live Group Ballot
              </p>
              <h1 className="font-serif text-xl sm:text-3xl text-stone-900 dark:text-stone-50">
                {myVote ? 'Vote locked — waiting for the room…' : 'Cast your secret vote'}
              </h1>
            </div>

            <AnimatePresence mode="wait">
              <div
                key={`${sd.matchNumber}-${filmA.id}-${filmB.id}`}
                className="relative grid grid-cols-2 gap-3 sm:gap-8 items-stretch"
              >
                {[filmA, filmB].map((film) => {
                  const picked = myVote === film.id;
                  return (
                    <LobbyCard3D key={film.id} maxTilt={4} className="flex w-full rounded-2xl">
                      <motion.button
                        type="button"
                        disabled={busy}
                        onClick={() => castVote(film.id)}
                        initial={reduced ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduced ? undefined : { opacity: 0, y: -10 }}
                        className={`group relative flex w-full flex-col rounded-2xl programme-card film-gate p-2.5 sm:p-5 text-left cursor-pointer transition-all ${
                          picked
                            ? 'ring-2 ring-[#B86426] dark:ring-[#E59A4D]'
                            : myVote
                              ? 'opacity-60 hover:opacity-90'
                              : 'hover:border-stone-400 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="relative w-full aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift">
                          {film.posterUrl && (
                            <img src={film.posterUrl} alt={film.title} className="h-full w-full object-cover" />
                          )}
                          {picked && (
                            <div className="absolute inset-0 grid place-items-center bg-stone-950/45 backdrop-blur-[1px]">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-tungsten px-3.5 py-1.5 text-xs font-semibold text-stone-50 dark:text-[#141210] shadow-lg">
                                <Check size={14} strokeWidth={2.5} /> Your vote
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="mt-3 space-y-1">
                          <h2 className="font-serif text-base sm:text-2xl leading-snug text-stone-900 dark:text-stone-50 line-clamp-2">
                            {film.title}
                          </h2>
                          <p className={`text-xs tabular-nums ${mutedText}`}>
                            {film.year ?? '—'}
                            {film.runtime ? ` · ${film.runtime}m` : ''}
                            {film.voteAverage ? ` · ★ ${film.voteAverage.toFixed(1)}` : ''}
                          </p>
                          {film.toneHook && (
                            <p className="line-clamp-2 text-xs text-stone-700 dark:text-stone-300">
                              {film.toneHook}
                            </p>
                          )}
                        </div>
                      </motion.button>
                    </LobbyCard3D>
                  );
                })}
                <div
                  aria-hidden="true"
                  className="grid pointer-events-none absolute left-1/2 top-[34%] sm:top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 h-8 w-8 sm:h-11 sm:w-11 place-items-center rounded-full border border-tungsten bg-[#F6F2EA] font-serif italic text-xs sm:text-base text-tungsten dark:bg-[#11100E]"
                >
                  vs
                </div>
              </div>
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
