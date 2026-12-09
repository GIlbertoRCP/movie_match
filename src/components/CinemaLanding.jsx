import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Command,
  Film,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCircle2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import PosterVault3D from './PosterVault3D';
import { useAuth } from '../context/auth';
import { cinemaAudio } from '../utils/cinemaFx';
import { tagChip, tungstenButton } from './ui';

const VAULT_MOODS = [
  { id: null, label: 'All Films' },
  { id: 'cozy', label: 'Cozy & Warm' },
  { id: 'tense', label: 'Taut & Tense' },
  { id: 'mind-bending', label: 'Mind-Bending' },
  { id: 'laugh', label: 'Sharp Comedy' },
  { id: 'prestige', label: 'Prestige Drama' },
  { id: 'late-night', label: 'Late Night' },
  { id: 'international', label: 'World Cinema' },
];

// Full-Viewport Curved 3D IMAX Poster Vault Opening Screen.
// Spin real movie posters in 3D, spotlight moods in real time, click any poster to seed tonight's run,
// or dive straight into Quick Calibration, 8-Film Showdown, or Watch Party.
export default function CinemaLanding({
  vaultFilms = [],
  catalogCount = 3772,
  soundEnabled = false,
  onToggleSound,
  onOpenCmdK,
  onEnterApp, // (action: 'start_solo' | 'console' | 'bracket' | 'multiplayer', opts?: { moodPreset?, seedMovie? }) => void
}) {
  const { user, friendsData, setAuthModalOpen } = useAuth();
  const [selectedMood, setSelectedMood] = useState(null);
  const [hoveredMood, setHoveredMood] = useState(null);
  const [hoveredFilm, setHoveredFilm] = useState(null);
  const [selectedFilm, setSelectedFilm] = useState(null);
  const [diving, setDiving] = useState(false);
  const reduced = useReducedMotion();

  const activeMood = hoveredMood ?? selectedMood;
  const ambientFilm = selectedFilm || hoveredFilm;

  const triggerLaunch = useCallback(
    (action = 'console', opts = {}) => {
      if (diving) return;
      cinemaAudio.lightsDown();
      const payload = {
        moodPreset: opts.moodPreset !== undefined ? opts.moodPreset : selectedMood,
        seedMovie: opts.seedMovie ?? null,
      };
      if (reduced) {
        onEnterApp(action, payload);
        return;
      }
      setDiving(true);
      setTimeout(() => {
        onEnterApp(action, payload);
      }, 340);
    },
    [diving, selectedMood, reduced, onEnterApp]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && selectedFilm) {
        setSelectedFilm(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedFilm]);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0B0A09] text-stone-100 flex flex-col">
      {/* Ultra-subtle Ambient Cinema Backdrop Wash matching hovered/clicked poster */}
      <AnimatePresence>
        {ambientFilm && !reduced && (
          <motion.div
            key={ambientFilm.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <img
              src={ambientFilm.backdropUrl || ambientFilm.posterUrl}
              alt=""
              className="h-full w-full scale-110 object-cover blur-3xl opacity-[0.18]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle warm tungsten top projector glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 40% at 50% -8%, rgba(229, 154, 77, 0.14) 0%, transparent 65%)',
        }}
      />

      {/* Minimalist Top Bar */}
      <header className="relative z-30 flex items-center justify-between px-4 pt-4 sm:px-8 sm:pt-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E59A4D]/50 bg-[#E59A4D]/15 text-[#E59A4D]">
            <Film size={15} aria-hidden="true" />
          </span>
          <div>
            <p className="font-serif text-lg leading-none text-stone-50">Movie Match</p>
            <p className="mt-0.5 text-[10px] font-mono uppercase tracking-[0.18em] text-stone-400">
              3D Poster Vault · {catalogCount.toLocaleString()} Films
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenCmdK}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/70 bg-[#141210]/75 px-3 py-1.5 text-xs text-stone-300 backdrop-blur-sm hover:border-[#E59A4D]/60 hover:text-stone-50 transition-colors cursor-pointer"
          >
            <Command size={12} aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="font-mono text-[10px] text-stone-400">⌘K</kbd>
          </button>

          <button
            type="button"
            onClick={() => triggerLaunch('multiplayer')}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/70 bg-[#141210]/75 px-3 py-1.5 text-xs text-stone-200 backdrop-blur-sm hover:border-[#E59A4D]/60 hover:text-[#E59A4D] transition-colors cursor-pointer"
          >
            <Users size={13} aria-hidden="true" />
            <span className="hidden sm:inline">Watch Party</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute cinema foley sound' : 'Enable cinema foley sound'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-colors cursor-pointer ${
              soundEnabled
                ? 'border-[#E59A4D]/70 bg-[#E59A4D]/20 text-[#E59A4D]'
                : 'border-stone-700/70 bg-[#141210]/75 text-stone-400 hover:text-stone-100'
            }`}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <button
            type="button"
            onClick={() => (user ? triggerLaunch('friends') : setAuthModalOpen(true))}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/70 bg-[#141210]/75 px-3 py-1.5 text-xs text-stone-200 backdrop-blur-sm hover:border-[#E59A4D]/60 hover:text-[#E59A4D] transition-colors cursor-pointer"
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-4 w-4 rounded-full object-cover" />
            ) : (
              <UserCircle2 size={14} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{user ? `@${user.handle}` : 'Sign in'}</span>
            {friendsData?.incomingRequests?.length > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E59A4D] px-1 text-[10px] font-bold text-[#141210]">
                {friendsData.incomingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => triggerLaunch('console')}
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3.5 py-1.5 text-xs font-medium text-stone-950 hover:bg-[#E59A4D] transition-colors cursor-pointer"
          >
            <SlidersHorizontal size={12} aria-hidden="true" />
            <span className="hidden sm:inline">Filters &amp; Console</span>
            <span className="sm:hidden">Console</span>
          </button>
        </div>
      </header>

      {/* Top Editorial Whisper Title (cleanly above the 3D poster arc) */}
      <div className="relative z-20 px-4 pt-3 sm:pt-4 text-center pointer-events-none">
        <h1 className="font-serif text-3xl sm:text-5xl tracking-[-0.02em] text-stone-50">
          Spin the vault. Pick a <span className="italic text-[#E59A4D]">spark</span>.
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-stone-400">
          {hoveredFilm ? (
            <span>
              <span className="font-serif italic text-base text-stone-100">{hoveredFilm.title}</span>
              {hoveredFilm.year ? ` · ${hoveredFilm.year}` : ''}
              {hoveredFilm.directors?.[0] ? ` · Dir. ${hoveredFilm.directors[0]}` : ''}
              {' · '}
              <span className="text-[#E59A4D]">Click poster to seed tonight</span>
            </span>
          ) : (
            'Drag or scroll to orbit · Hover a mood to spotlight · Click any poster to start from it'
          )}
        </p>
      </div>

      {/* CENTER STAGE: Curved 3D IMAX Poster Vault */}
      <main className="relative z-10 flex-1 min-h-0">
        <PosterVault3D
          films={vaultFilms}
          activeMood={activeMood}
          selectedFilm={selectedFilm}
          diving={diving}
          reducedMotion={Boolean(reduced)}
          onHoverFilm={setHoveredFilm}
          onSelectFilm={setSelectedFilm}
        />
      </main>

      {/* FLOATING BOTTOM MOOD SPOTLIGHT & LAUNCH DOCK */}
      <footer className="relative z-30 mx-auto w-full max-w-5xl px-4 pb-5 pt-2 sm:px-6">
        <div className="rounded-3xl border border-stone-800/90 bg-[#141210]/85 p-3 sm:p-4 backdrop-blur-md shadow-2xl space-y-3">
          {/* Interactive Mood Spotlight Rail */}
          <div
            role="radiogroup"
            aria-label="Spotlight a mood in the 3D vault"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          >
            {VAULT_MOODS.map((m) => {
              const active = selectedMood === m.id;
              return (
                <button
                  key={m.id ?? 'all'}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onMouseEnter={() => setHoveredMood(m.id)}
                  onMouseLeave={() => setHoveredMood(null)}
                  onClick={() => {
                    cinemaAudio.cameraSwoop();
                    setSelectedMood(m.id);
                  }}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E59A4D] text-[#141210] shadow-xs'
                      : 'bg-white/5 text-stone-300 hover:bg-white/12 hover:text-stone-50'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Direct Launch Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-3">
            <p className="hidden md:block text-xs text-stone-400">
              {selectedMood
                ? `Mood locked: ${VAULT_MOODS.find((x) => x.id === selectedMood)?.label} — ready to calibrate`
                : 'Zero scrolling · Converge on 3 watchable picks in 6 fast choices'}
            </p>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() => triggerLaunch('console')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700/80 bg-white/5 px-3.5 py-2 text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                Streaming &amp; Watchlist
              </button>

              <button
                type="button"
                onClick={() => triggerLaunch('bracket')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700/80 bg-white/5 px-3.5 py-2 text-xs font-medium text-stone-200 hover:border-[#E59A4D]/60 hover:text-[#E59A4D] transition-colors cursor-pointer"
              >
                <Trophy size={13} aria-hidden="true" />
                8-Film Showdown
              </button>

              <button
                type="button"
                onClick={() => triggerLaunch('start_solo')}
                className={`${tungstenButton} px-5 py-2 text-xs sm:text-sm cursor-pointer`}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>
                  {selectedMood
                    ? `Start ${VAULT_MOODS.find((x) => x.id === selectedMood)?.label}`
                    : 'Start 6-Round Calibration'}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* CLICKED POSTER INSTANT-SEED MODAL */}
      <AnimatePresence>
        {selectedFilm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vault-seed-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-xs"
            onClick={() => setSelectedFilm(null)}
          >
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="programme-card film-gate relative w-full max-w-lg overflow-hidden rounded-3xl text-stone-100"
            >
              {selectedFilm.backdropUrl && (
                <div className="relative h-40 w-full overflow-hidden bg-stone-900">
                  <img
                    src={selectedFilm.backdropUrl}
                    alt=""
                    className="h-full w-full object-cover opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1A1816] via-[#1A1816]/45 to-stone-950/35" />
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedFilm(null)}
                aria-label="Close preview"
                className="absolute right-4 top-4 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-950/75 text-stone-200 hover:bg-stone-950 cursor-pointer"
              >
                <X size={15} />
              </button>

              <div className={`p-5 sm:p-6 space-y-4 ${selectedFilm.backdropUrl ? '-mt-16 relative z-10' : ''}`}>
                <div className="flex gap-4 items-end">
                  <div className="w-24 sm:w-28 shrink-0 aspect-[2/3] overflow-hidden rounded-xl bg-stone-800 poster-lift ring-4 ring-[#1A1816]">
                    {selectedFilm.posterUrl && (
                      <img
                        src={selectedFilm.posterUrl}
                        alt={selectedFilm.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-0.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#E59A4D]">
                      Selected from 3D Vault
                    </p>
                    <h2 id="vault-seed-title" className="mt-0.5 font-serif text-2xl sm:text-3xl leading-tight text-stone-50">
                      {selectedFilm.title}
                    </h2>
                    <p className="mt-1 text-xs text-stone-400 tabular-nums">
                      {selectedFilm.year ?? '—'}
                      {selectedFilm.runtime ? ` · ${selectedFilm.runtime}m` : ''}
                      {selectedFilm.voteAverage ? ` · ★ ${selectedFilm.voteAverage.toFixed(1)}` : ''}
                      {selectedFilm.directors?.[0] ? ` · Dir. ${selectedFilm.directors[0]}` : ''}
                    </p>
                  </div>
                </div>

                {(selectedFilm.toneHook || selectedFilm.overview) && (
                  <p className="text-sm leading-relaxed text-stone-300 line-clamp-3">
                    {selectedFilm.overview || selectedFilm.toneHook}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {(selectedFilm.genres || []).slice(0, 4).map((g) => (
                    <span key={g} className={tagChip}>
                      {g}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerLaunch('start_solo', { seedMovie: selectedFilm })}
                    className={`${tungstenButton} flex-1 py-2.5 text-xs sm:text-sm cursor-pointer`}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    Start calibration seeded from this film
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerLaunch('console', { seedMovie: selectedFilm })}
                    className="rounded-xl border border-stone-700 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Add filters first
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
