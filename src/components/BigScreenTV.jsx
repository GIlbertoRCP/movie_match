import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Film, Loader2, Sparkles, Trophy, Tv, Users } from 'lucide-react';
import QrCode from './QrCode';
import GroupChemistryCard from './GroupChemistryCard';
import { useGame } from '../game/useGame';

function joinLinkFor(code) {
  const url = new URL(window.location.href);
  url.search = `?room=${code}`;
  url.hash = '';
  return url.toString();
}

// Living-Room / Big-Screen TV Spectator Mode (?tv=CODE).
// Read-only display over the 3D Taste Nebula backdrop: shows giant QR in Lobby,
// live circular player progress rings during Calibration/Showdown, and a theatrical
// Feature Presentation + Overlaid Taste Constellation marquee on Consensus!
export default function BigScreenTV({ code, onExit }) {
  const { room, connected, spectateRoom } = useGame();
  const [error, setError] = useState(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!connected || !code) return;
    let active = true;
    spectateRoom(code).then((reply) => {
      if (active && !reply.ok) setError(reply.error || 'room_not_found');
      else if (active) setError(null);
    });
    return () => {
      active = false;
    };
  }, [connected, code, spectateRoom]);

  const joinUrl = joinLinkFor(code);
  const phase = room?.phase || 'lobby';
  const hero = room?.consensus?.recommendations?.[0] || null;
  const champ = room?.showdown?.champion || null;
  const backdropSrc = champ?.backdropUrl || hero?.movie?.backdropUrl || null;

  return (
    <div className="relative min-h-dvh w-screen overflow-hidden bg-[#0B0A09] text-stone-100 flex flex-col">
      {/* Lush Obsidian + Warm Tungsten Projection Backdrop (plus winning film still on reveal) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 50% at 50% -10%, rgba(229, 154, 77, 0.16) 0%, transparent 65%), radial-gradient(ellipse 60% 50% at 85% 85%, rgba(224, 90, 71, 0.08) 0%, transparent 65%), #0B0A09',
        }}
      />
      {backdropSrc && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={backdropSrc}
            alt=""
            className="h-full w-full scale-110 object-cover blur-3xl opacity-[0.18]"
          />
        </div>
      )}

      {/* Top TV Header Bar */}
      <header className="relative z-20 flex items-center justify-between px-8 pt-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E59A4D]/60 bg-[#E59A4D]/15 text-[#E59A4D]">
            <Tv size={18} aria-hidden="true" />
          </span>
          <div>
            <p className="font-serif text-2xl leading-none text-stone-50">Movie Match</p>
            <p className="mt-1 font-mono text-xs uppercase tracking-[0.2em] text-[#E59A4D]">
              Big-Screen Display · Room {code}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="rounded-full border border-stone-700 bg-[#141210]/80 px-4 py-1.5 text-xs text-stone-300 hover:border-[#E59A4D] hover:text-stone-50 cursor-pointer"
        >
          Exit TV Mode
        </button>
      </header>

      <main className="relative z-20 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-8 py-8">
        {error ? (
          <div className="mx-auto max-w-md text-center space-y-3">
            <h1 className="font-serif text-4xl text-stone-50">Room {code} not found</h1>
            <p className="text-sm text-stone-400">
              Start a Watch Party room on any phone or laptop first, then open Big-Screen TV mode.
            </p>
          </div>
        ) : !room ? (
          <div className="text-center space-y-3">
            <Loader2 size={28} className="mx-auto animate-spin text-[#E59A4D] motion-reduce:animate-none" />
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-stone-400">
              Connecting to projection feed {code}…
            </p>
          </div>
        ) : phase === 'lobby' ? (
          <div className="grid gap-10 lg:grid-cols-[1fr_auto] items-center">
            <div className="space-y-6">
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#E59A4D]">
                Scan on your phone to join tonight&apos;s screening
              </p>
              <p className="font-serif text-8xl sm:text-[7.5rem] leading-none tracking-[0.14em] text-stone-50 tabular-nums">
                {room.code}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {room.players.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E59A4D]/40 bg-[#141210]/85 px-4 py-2 text-base font-medium text-stone-100"
                  >
                    <Users size={15} className="text-[#E59A4D]" />
                    {p.name}
                    {p.isHost && <span className="text-xs text-[#E59A4D]">Host</span>}
                  </span>
                ))}
              </div>
              {room.anonymousDealbreakers?.length > 0 && (
                <p className="text-sm text-stone-400">
                  Secret dealbreakers active:{' '}
                  <span className="text-[#E59A4D]">{room.anonymousDealbreakers.join(' · ')}</span>
                </p>
              )}
            </div>

            <div className="inline-flex flex-col items-center gap-3 rounded-3xl border border-[#E59A4D]/45 bg-stone-50 p-6 text-stone-900 shadow-2xl">
              <QrCode value={joinUrl} size={220} label={`Scan to join room ${room.code}`} />
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-stone-700">
                Join Room {room.code}
              </p>
            </div>
          </div>
        ) : phase === 'calibrating' ? (
          <div className="space-y-10 text-center">
            <div className="space-y-2">
              <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-[#E59A4D]">
                <Sparkles size={14} /> Calibrating Taste Vectors on Phones
              </p>
              <h1 className="font-serif text-5xl sm:text-6xl text-stone-50">
                House lights down — lock in your choices
              </h1>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {room.players.map((p) => {
                const total = Math.max(1, room.totalRounds || 6);
                const pct = p.finished ? 100 : Math.round((p.roundsDone / total) * 100);
                const C = 2 * Math.PI * 34;
                return (
                  <div
                    key={p.id}
                    className="rounded-3xl border border-stone-800 bg-[#141210]/85 p-6 flex flex-col items-center gap-3 backdrop-blur-md"
                  >
                    <div className="relative grid h-20 w-20 place-items-center">
                      <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
                        <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          fill="none"
                          stroke="#E59A4D"
                          strokeWidth="4.5"
                          strokeDasharray={C}
                          strokeDashoffset={C * (1 - pct / 100)}
                          strokeLinecap="round"
                          className="transition-[stroke-dashoffset] duration-500"
                        />
                      </svg>
                      <span className="absolute font-serif text-xl tabular-nums text-stone-50">
                        {p.finished ? <Check size={22} className="text-[#E59A4D]" /> : `${p.roundsDone}/${total}`}
                      </span>
                    </div>
                    <p className="font-serif text-2xl text-stone-100">{p.name}</p>
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-stone-400">
                      {p.finished ? 'Vector Locked' : 'Calibrating'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : phase === 'showdown' ? (
          champ ? (
            <div className="text-center space-y-6">
              <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-[#E59A4D]">
                <Trophy size={15} /> Group Showdown Champion
              </p>
              <div className="mx-auto flex flex-col md:flex-row items-center justify-center gap-8 max-w-4xl rounded-3xl border border-[#E59A4D]/50 bg-[#141210]/90 p-8 text-left">
                {champ.posterUrl && (
                  <img src={champ.posterUrl} alt={champ.title} className="w-48 aspect-[2/3] rounded-2xl object-cover poster-lift" />
                )}
                <div className="space-y-3">
                  <h1 className="font-serif text-5xl text-stone-50">{champ.title}</h1>
                  <p className="text-base text-stone-300">
                    {champ.year} · {champ.runtime ? `${champ.runtime}m · ` : ''}★ {champ.voteAverage?.toFixed(1)}
                  </p>
                  <p className="text-sm leading-relaxed text-stone-300">{champ.overview}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-6">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#E59A4D]">
                Live Group Showdown · Match {room.showdown?.matchNumber}/{room.showdown?.totalMatches}
              </p>
              <div className="grid grid-cols-2 gap-8 max-w-4xl mx-auto">
                {(room.showdown?.pair || []).map((f) => (
                  <div key={f.id} className="rounded-3xl border border-stone-800 bg-[#141210]/85 p-5 space-y-3">
                    {f.posterUrl && (
                      <img src={f.posterUrl} alt={f.title} className="mx-auto h-72 aspect-[2/3] rounded-2xl object-cover poster-lift" />
                    )}
                    <h2 className="font-serif text-3xl text-stone-50">{f.title}</h2>
                    <p className="text-sm text-stone-400">{f.year} · {f.runtime ? `${f.runtime}m` : ''}</p>
                  </div>
                ))}
              </div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-400">
                {room.showdown?.votedPlayerIds?.length || 0} of {room.players.length} ballots cast on phones
              </p>
            </div>
          )
        ) : hero ? (
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] items-center">
              <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-start rounded-3xl border border-[#E59A4D]/50 bg-[#141210]/90 p-7">
                {hero.movie.posterUrl && (
                  <img
                    src={hero.movie.posterUrl}
                    alt={hero.movie.title}
                    className="w-44 shrink-0 aspect-[2/3] rounded-2xl object-cover poster-lift"
                  />
                )}
                <div className="space-y-3">
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.2em] text-[#E59A4D]">
                    <Film size={13} /> Feature Presentation · {hero.groupScore}% Group Fit
                  </p>
                  <h1 className="font-serif text-4xl sm:text-5xl text-stone-50 leading-tight">
                    {hero.movie.title}
                  </h1>
                  <p className="text-sm text-stone-300">
                    {hero.movie.year}
                    {hero.movie.runtime ? ` · ${hero.movie.runtime}m` : ''}
                    {hero.movie.directors?.[0] ? ` · Dir. ${hero.movie.directors[0]}` : ''}
                  </p>
                  <p className="text-sm leading-relaxed text-stone-300 line-clamp-3">
                    {hero.whyItWon?.summary || hero.movie.overview}
                  </p>
                  <div className="space-y-1.5 pt-2">
                    {(hero.playerScores || []).map((ps) => (
                      <div key={ps.playerId} className="flex items-center gap-3 text-xs">
                        <span className="w-24 truncate text-stone-200">{ps.name}</span>
                        <div className="h-2 flex-1 rounded-full bg-stone-800 overflow-hidden">
                          <div className="h-full rounded-full bg-[#E59A4D]" style={{ width: `${ps.matchPct}%` }} />
                        </div>
                        <span className="w-10 text-right font-serif text-sm text-stone-100">{ps.matchPct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {room.consensus?.chemistry && (
                <GroupChemistryCard
                  chemistry={room.consensus.chemistry}
                  spotlightPlayerId={room.spotlightPlayerId}
                />
              )}
            </div>
          </motion.div>
        ) : null}
      </main>
    </div>
  );
}
