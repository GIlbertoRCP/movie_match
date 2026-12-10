import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import PosterVault3D from './PosterVault3D';
import TopNav from './TopNav';
import { useLanguage } from '../context/language';
import { cinemaAudio } from '../utils/cinemaFx';
import { tagChip, tungstenButton } from './ui';

const VAULT_MOOD_IDS = [null, 'cozy', 'tense', 'mind-bending', 'laugh', 'prestige', 'late-night', 'international'];

// Full-Viewport Curved 3D IMAX Poster Vault Opening Screen.
// Spin real movie posters in 3D, spotlight moods in real time, click any poster to seed tonight's run,
// or dive straight into Quick Calibration, 8-Film Showdown, or Watch Party.
export default function CinemaLanding({
  vaultFilms = [],
  catalogCount = 3772,
  archiveCount = 0,
  soundEnabled = false,
  onToggleSound,
  onOpenCmdK,
  onOpenSettings,
  onEnterApp, // (action: 'start_solo' | 'console' | 'bracket' | 'multiplayer' | 'archive' | 'friends', opts?: { moodPreset?, seedMovie? }) => void
}) {
  const { t } = useLanguage();
  const [selectedMood, setSelectedMood] = useState(null);
  const [hoveredMood, setHoveredMood] = useState(null);
  const [hoveredFilm, setHoveredFilm] = useState(null);
  const [selectedFilm, setSelectedFilm] = useState(null);
  const [diving, setDiving] = useState(false);
  const reduced = useReducedMotion();

  const vaultMoods = VAULT_MOOD_IDS.map((id) => ({
    id,
    label: id ? t(`moods.${id}`) : t('vault.allFilms'),
  }));
  const selectedMoodLabel = selectedMood
    ? vaultMoods.find((x) => x.id === selectedMood)?.label || selectedMood
    : null;

  const activeMood = hoveredMood ?? selectedMood;
  const ambientFilm = selectedFilm || hoveredFilm;

  const triggerLaunch = useCallback(
    (action = 'console', opts = {}) => {
      if (diving) return;
      const payload = {
        moodPreset: opts.moodPreset !== undefined ? opts.moodPreset : selectedMood,
        seedMovie: opts.seedMovie ?? null,
      };
      // Instant tab navigation (Calibrate, Friends, Archive) — zero sluggish delay.
      const isTabSwitch =
        action === 'console' ||
        action === 'friends' ||
        action === 'multiplayer' ||
        action === 'archive';
      if (isTabSwitch || reduced) {
        cinemaAudio.shutterClick(820);
        onEnterApp(action, payload);
        return;
      }
      // Snappy 95ms shutter blink when launching directly into a calibration or bracket.
      cinemaAudio.lightsDown();
      setDiving(true);
      setTimeout(() => {
        onEnterApp(action, payload);
      }, 95);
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
    <div className="relative h-dvh w-screen overflow-hidden bg-[#F6F2EA] text-stone-900 dark:bg-[#0B0A09] dark:text-stone-100 flex flex-col transition-colors">
      {/* Ultra-subtle Ambient Cinema Backdrop Wash matching hovered/clicked poster */}
      <AnimatePresence>
        {ambientFilm && !reduced && (
          <motion.div
            key={ambientFilm.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <img
              src={ambientFilm.backdropUrl || ambientFilm.posterUrl}
              alt=""
              className="h-full w-full scale-110 object-cover blur-3xl opacity-[0.09] dark:opacity-[0.18]"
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
            'radial-gradient(ellipse 65% 40% at 50% -8%, rgba(229, 154, 77, 0.16) 0%, transparent 65%)',
        }}
      />

      {/* Unified Architectural Cinema Masthead */}
      <TopNav
        surface="vault"
        activeTab="vault"
        catalogCount={catalogCount}
        archiveCount={archiveCount}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenCmdK={onOpenCmdK}
        onOpenSettings={onOpenSettings}
        onSelectTab={(tab) => {
          if (tab === 'vault') return;
          if (tab === 'calibrate') triggerLaunch('console');
          else if (tab === 'party') triggerLaunch('multiplayer');
          else if (tab === 'archive') triggerLaunch('archive');
          else if (tab === 'friends') triggerLaunch('friends');
        }}
      />

      {/* Top Editorial Whisper Title (cleanly above the 3D poster arc) */}
      <div className="relative z-20 px-4 pt-3 sm:pt-4 text-center pointer-events-none">
        <h1 className="font-serif text-3xl sm:text-5xl tracking-[-0.02em] text-stone-900 dark:text-stone-50">
          {t('vault.headlinePre')}
          <span className="italic text-[#B86426] dark:text-[#E59A4D]">{t('vault.headlineAccent')}</span>.
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400">
          {hoveredFilm ? (
            <span>
              <span className="font-serif italic text-base text-stone-900 dark:text-stone-100">{hoveredFilm.title}</span>
              {hoveredFilm.year ? ` · ${hoveredFilm.year}` : ''}
              {hoveredFilm.directors?.[0] ? ` · Dir. ${hoveredFilm.directors[0]}` : ''}
              {' · '}
              <span className="text-[#B86426] dark:text-[#E59A4D]">{t('vault.clickToSeed')}</span>
            </span>
          ) : (
            t('vault.subtitle')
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
        <div className="rounded-3xl border border-[#DFD7C8] bg-[#FAF6EE]/90 p-3 sm:p-4 backdrop-blur-md shadow-xl dark:border-stone-800/90 dark:bg-[#141210]/85 dark:shadow-2xl space-y-3">
          {/* Interactive Mood Spotlight Rail */}
          <div
            role="radiogroup"
            aria-label="Spotlight a mood in the 3D vault"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          >
            {vaultMoods.map((m) => {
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
                      ? 'bg-[#B86426] text-stone-50 shadow-xs dark:bg-[#E59A4D] dark:text-[#141210]'
                      : 'bg-black/[0.04] text-stone-700 hover:bg-black/[0.09] hover:text-stone-950 dark:bg-white/5 dark:text-stone-300 dark:hover:bg-white/12 dark:hover:text-stone-50'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Direct Launch Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD4] pt-3 dark:border-stone-800/80">
            <p className="hidden md:block text-xs text-stone-600 dark:text-stone-400">
              {selectedMoodLabel
                ? t('vault.moodLocked', { mood: selectedMoodLabel })
                : t('vault.zeroScrolling')}
            </p>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() => triggerLaunch('console')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD8CA] bg-white/70 px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-white transition-colors cursor-pointer dark:border-stone-700/80 dark:bg-white/5 dark:text-stone-200 dark:hover:bg-white/10"
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                {t('vault.streamingWatchlist')}
              </button>

              <button
                type="button"
                onClick={() => triggerLaunch('bracket')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD8CA] bg-white/70 px-3.5 py-2 text-xs font-medium text-stone-800 hover:border-[#B86426]/60 hover:text-[#B86426] transition-colors cursor-pointer dark:border-stone-700/80 dark:bg-white/5 dark:text-stone-200 dark:hover:border-[#E59A4D]/60 dark:hover:text-[#E59A4D]"
              >
                <Trophy size={13} aria-hidden="true" />
                {t('vault.showdown')}
              </button>

              <button
                type="button"
                onClick={() => triggerLaunch('start_solo')}
                className={`${tungstenButton} px-5 py-2 text-xs sm:text-sm cursor-pointer`}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>
                  {selectedMoodLabel
                    ? t('vault.startMood', { mood: selectedMoodLabel })
                    : t('vault.startCalibration')}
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
              className="programme-card film-gate relative w-full max-w-lg overflow-hidden rounded-3xl text-stone-900 dark:text-stone-100"
            >
              {selectedFilm.backdropUrl && (
                <div className="relative h-40 w-full overflow-hidden bg-stone-900">
                  <img
                    src={selectedFilm.backdropUrl}
                    alt=""
                    className="h-full w-full object-cover opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#FAF6EE] via-[#FAF6EE]/45 to-stone-950/35 dark:from-[#1A1816] dark:via-[#1A1816]/45 dark:to-stone-950/35" />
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
                  <div className="w-24 sm:w-28 shrink-0 aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift ring-4 ring-[#FAF6EE] dark:ring-[#1A1816]">
                    {selectedFilm.posterUrl && (
                      <img
                        src={selectedFilm.posterUrl}
                        alt={selectedFilm.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-0.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-tungsten">
                      {t('vault.selectedBadge')}
                    </p>
                    <h2 id="vault-seed-title" className="mt-0.5 font-serif text-2xl sm:text-3xl leading-tight text-stone-900 dark:text-stone-50">
                      {selectedFilm.title}
                    </h2>
                    <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 tabular-nums">
                      {selectedFilm.year ?? '—'}
                      {selectedFilm.runtime ? ` · ${selectedFilm.runtime}m` : ''}
                      {selectedFilm.voteAverage ? ` · ★ ${selectedFilm.voteAverage.toFixed(1)}` : ''}
                      {selectedFilm.directors?.[0] ? ` · Dir. ${selectedFilm.directors[0]}` : ''}
                    </p>
                  </div>
                </div>

                {(selectedFilm.toneHook || selectedFilm.overview) && (
                  <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300 line-clamp-3">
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
                    {t('vault.seedBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerLaunch('console', { seedMovie: selectedFilm })}
                    className="rounded-xl border border-[#DFD8CA] bg-white/70 px-3.5 py-2.5 text-xs font-medium text-stone-800 hover:bg-white transition-colors cursor-pointer dark:border-stone-700 dark:bg-white/5 dark:text-stone-200 dark:hover:bg-white/10"
                  >
                    {t('vault.addFiltersFirst')}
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
