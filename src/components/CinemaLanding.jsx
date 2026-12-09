import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bookmark,
  Command,
  Compass,
  Film,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import CinemaStage3D from './CinemaStage3D';
import { cinemaAudio, useScrambleText } from '../utils/cinemaFx';

const CHAPTERS = [
  {
    code: '01',
    title: 'CALIBRATE',
    kicker: 'LAPLACE-BALD ACTIVE LEARNING · 384D BGE-SMALL',
    sub: 'Six or ten fast pairwise choices slice a 3,772-film semantic galaxy—converging on 3 watchable picks with a live morphing Taste Fingerprint.',
    cta: 'ENTER CALIBRATION',
    action: 'console',
    icon: Sparkles,
  },
  {
    code: '02',
    title: 'SHOWDOWN',
    kicker: '8-FILM ELIMINATION TOURNAMENT · QF → SF → FINAL',
    sub: 'Pit eight diverse contenders head-to-head on 3D lobby cards until one champion film takes tonight’s marquee—complete with double-feature nightcaps.',
    cta: 'LAUNCH SHOWDOWN',
    action: 'bracket',
    icon: Trophy,
  },
  {
    code: '03',
    title: 'WATCH PARTY',
    kicker: 'NASH SOCIAL WELFARE · PARALLEL GROUP ROOMS',
    sub: 'Sync friends on their phones or send an async Friday link. Secret dealbreakers, live overlaid Taste Fingerprints, group showdowns, and Big-Screen TV mode.',
    cta: 'OPEN WATCH PARTY',
    action: 'multiplayer',
    icon: Users,
  },
  {
    code: '04',
    title: 'TASTE SPACE',
    kicker: 'INTERACTIVE 3D EMBEDDING NEBULA · CLICK ANY STAR',
    sub: 'Every point floating before you is a real TMDB film projected from 384 dimensions. Hover any bright star—or click a reticle—to inspect and seed tonight’s session.',
    cta: 'EXPLORE CONSOLE',
    action: 'console',
    icon: Compass,
  },
  {
    code: '05',
    title: 'SCREENING ROOM',
    kicker: 'ZERO-LOGIN WATCH DIARY · PAST PROGRAMMES',
    sub: 'Keep a portable Saved Queue, rate seen films to nudge future priors, revisit past Taste Fingerprints, or drop in a Letterboxd CSV anytime.',
    cta: 'OPEN ARCHIVE',
    action: 'console',
    icon: Bookmark,
  },
];

// Tactile Orano/F1-style "Click & Hold · House Lights Down" button (accessible click + hold ring).
function LightsDownButton({ label, onTrigger, reduced }) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const firedRef = useRef(false);

  const stopHold = () => {
    setHolding(false);
    cancelAnimationFrame(rafRef.current);
    setProgress(0);
  };

  const handlePointerDown = () => {
    if (reduced) {
      onTrigger();
      return;
    }
    firedRef.current = false;
    setHolding(true);
    startRef.current = performance.now();
    cinemaAudio.shutterClick(660);

    const tick = (now) => {
      const p = Math.min(1, (now - startRef.current) / 480);
      setProgress(p);
      if (p >= 1) {
        firedRef.current = true;
        stopHold();
        onTrigger();
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerUp = () => {
    const elapsed = performance.now() - startRef.current;
    stopHold();
    // Instant crisp click also enters smoothly so users are never stuck holding!
    if (!firedRef.current && elapsed < 480) {
      onTrigger();
    }
  };

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const C = 2 * Math.PI * 15;
  const dashOffset = C * (1 - progress);

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={stopHold}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTrigger();
        }
      }}
      className="group inline-flex items-center gap-3 rounded-full border border-[#E59A4D]/60 bg-[#141210]/75 pl-2.5 pr-5 py-2 text-xs font-medium uppercase tracking-[0.18em] text-stone-100 backdrop-blur-md hover:border-[#E59A4D] hover:bg-[#1E1A16]/90 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D]"
    >
      <span className="relative grid h-9 w-9 place-items-center">
        <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90" aria-hidden="true">
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="rgba(229,154,77,0.22)"
            strokeWidth="1.8"
          />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="#E59A4D"
            strokeWidth="2.2"
            strokeDasharray={C}
            strokeDashoffset={holding ? dashOffset : C * 0.72}
            strokeLinecap="round"
            className="transition-[stroke-dashoffset] duration-75"
          />
        </svg>
        <ArrowRight
          size={14}
          aria-hidden="true"
          className="absolute text-[#E59A4D] transition-transform group-hover:translate-x-0.5"
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

// Full-viewport unobstructed 3D Cinema Stage initial screen ("00 · STAGE").
export default function CinemaLanding({
  nebula = null,
  catalogCount = 3772,
  soundEnabled = false,
  onToggleSound,
  onOpenCmdK,
  onEnterApp, // (action: 'console' | 'bracket' | 'multiplayer', opts?: { moodPreset?, seedMovie? }) => void
}) {
  const [chapter, setChapter] = useState(0);
  const [hotspots, setHotspots] = useState([]);
  const [focusedClusterId, setFocusedClusterId] = useState(null);
  const [hoveredStar, setHoveredStar] = useState(null);
  const [selectedStar, setSelectedStar] = useState(null);
  const [diving, setDiving] = useState(false);
  const wheelLockRef = useRef(0);
  const reduced = useReducedMotion();

  const activeChapter = CHAPTERS[chapter] || CHAPTERS[0];
  const scrambledTitle = useScrambleText(activeChapter.title, chapter, reduced);
  const focusedCluster = hotspots.find((h) => h.id === focusedClusterId) || null;

  const triggerDive = useCallback(
    (action = 'console', opts = {}) => {
      if (diving) return;
      cinemaAudio.lightsDown();
      if (reduced) {
        onEnterApp(action, opts);
        return;
      }
      setDiving(true);
      setTimeout(() => {
        onEnterApp(action, opts);
      }, 420);
    },
    [diving, reduced, onEnterApp]
  );

  // Wheel & arrow-key chapter scrubbing (just like F1-Prediction's showcase scrubber).
  useEffect(() => {
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) < 18) return;
      const now = Date.now();
      if (now - wheelLockRef.current < 480) return;
      wheelLockRef.current = now;
      setFocusedClusterId(null);
      cinemaAudio.cameraSwoop();
      setChapter((prev) => {
        const next = e.deltaY > 0 ? (prev + 1) % CHAPTERS.length : (prev - 1 + CHAPTERS.length) % CHAPTERS.length;
        return next;
      });
    };
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        setFocusedClusterId(null);
        cinemaAudio.cameraSwoop();
        setChapter((prev) => (prev + 1) % CHAPTERS.length);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        setFocusedClusterId(null);
        cinemaAudio.cameraSwoop();
        setChapter((prev) => (prev - 1 + CHAPTERS.length) % CHAPTERS.length);
      } else if (e.key === 'Escape' && (focusedClusterId || selectedStar)) {
        setFocusedClusterId(null);
        setSelectedStar(null);
      }
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [focusedClusterId, selectedStar]);

  const handleSelectStar = useCallback((star) => {
    cinemaAudio.shutterClick(980);
    setSelectedStar(star);
  }, []);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0B0A09] text-stone-100 select-none">
      {/* Full-viewport Three.js 3D Taste Nebula */}
      <CinemaStage3D
        nebula={nebula}
        chapterIndex={chapter}
        focusedClusterId={focusedClusterId}
        diving={diving}
        interactiveStars
        reducedMotion={Boolean(reduced)}
        onHotspotsUpdate={setHotspots}
        onHoverStar={setHoveredStar}
        onSelectStar={handleSelectStar}
      />

      {/* Subtle cinematic vignette so editorial typography always reads crisp over 3D stars */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(ellipse 75% 70% at 62% 50%, transparent 32%, rgba(11,10,9,0.72) 100%), linear-gradient(90deg, rgba(11,10,9,0.78) 0%, rgba(11,10,9,0.28) 42%, transparent 72%)',
        }}
      />

      {/* 3D-Projected Reticle Hotspots ("○") over real cinema mood clusters */}
      <div className="pointer-events-none fixed inset-0 z-20 hidden md:block">
        {hotspots.map((h) => {
          if (!h.visible) return null;
          const isFocused = focusedClusterId === h.id;
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => {
                cinemaAudio.cameraSwoop();
                setSelectedStar(null);
                setFocusedClusterId((prev) => (prev === h.id ? null : h.id));
              }}
              style={{
                transform: `translate3d(${h.x}px, ${h.y}px, 0) translate(-50%, -50%)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 group flex items-center gap-2 focus:outline-none cursor-pointer"
              aria-label={`Inspect ${h.label} cluster`}
            >
              <span
                className={`grid h-7 w-7 place-items-center rounded-full border transition-all duration-200 ${
                  isFocused
                    ? 'scale-115 border-[#E59A4D] bg-[#E59A4D]/25 shadow-[0_0_20px_rgba(229,154,77,0.45)]'
                    : 'border-stone-200/45 bg-[#0B0A09]/55 group-hover:scale-110 group-hover:border-[#E59A4D]'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: h.color }}
                />
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] backdrop-blur-xs transition-opacity ${
                  isFocused
                    ? 'opacity-100 border-[#E59A4D]/60 bg-[#141210]/90 text-[#E59A4D]'
                    : 'opacity-70 group-hover:opacity-100 border-stone-700/60 bg-[#0B0A09]/65 text-stone-200'
                }`}
              >
                {h.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hovered 3D Film Star HUD Tooltip */}
      <AnimatePresence>
        {hoveredStar && !selectedStar && (
          <motion.div
            key={hoveredStar.id}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            style={{
              left: Math.min(window.innerWidth - 230, Math.max(16, hoveredStar.screenX + 18)),
              top: Math.min(window.innerHeight - 96, Math.max(72, hoveredStar.screenY - 24)),
            }}
            className="pointer-events-none fixed z-30 flex items-center gap-2.5 rounded-xl border border-[#E59A4D]/45 bg-[#12100E]/92 px-3 py-2 backdrop-blur-md shadow-2xl"
          >
            {hoveredStar.posterPath && (
              <img
                src={`https://image.tmdb.org/t/p/w92${hoveredStar.posterPath}`}
                alt=""
                className="h-11 w-7.5 shrink-0 rounded-xs object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="truncate max-w-[165px] font-serif text-sm text-stone-50">
                {hoveredStar.title}
              </p>
              <p className="text-[10px] uppercase tracking-[0.12em] text-stone-400">
                {hoveredStar.year ?? '—'} · {hoveredStar.genre}
              </p>
              <p className="text-[10px] text-[#E59A4D] mt-0.5">Click star to seed</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Minimalist Telemetry HUD */}
      <header className="relative z-30 flex items-center justify-between px-5 pt-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E59A4D]/50 bg-[#E59A4D]/15 text-[#E59A4D]">
            <Film size={15} aria-hidden="true" />
          </span>
          <div>
            <p className="font-serif text-lg leading-none text-stone-50">Movie Match</p>
            <p className="mt-0.5 text-[10px] font-mono uppercase tracking-[0.18em] text-stone-400">
              00 · Cinema Stage · {catalogCount.toLocaleString()} Films
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCmdK}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/70 bg-[#141210]/70 px-3 py-1.5 text-xs text-stone-300 backdrop-blur-sm hover:border-[#E59A4D]/60 hover:text-stone-50 transition-colors cursor-pointer"
          >
            <Command size={12} aria-hidden="true" />
            <span className="hidden sm:inline">Search films</span>
            <kbd className="font-mono text-[10px] text-stone-400">⌘K</kbd>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute cinema foley sound' : 'Enable cinema foley sound'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-colors cursor-pointer ${
              soundEnabled
                ? 'border-[#E59A4D]/70 bg-[#E59A4D]/20 text-[#E59A4D]'
                : 'border-stone-700/70 bg-[#141210]/70 text-stone-400 hover:text-stone-100'
            }`}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <button
            type="button"
            onClick={() => triggerDive('console')}
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3.5 py-1.5 text-xs font-medium text-stone-950 hover:bg-[#E59A4D] transition-colors cursor-pointer"
          >
            <span>Enter App</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Unobstructed Editorial Overlay */}
      <main className="relative z-20 flex h-[calc(100dvh-116px)] flex-col justify-between px-5 py-6 sm:px-10 sm:py-10 pointer-events-none">
        <div className="flex flex-1 items-center justify-between gap-8">
          {/* Left Editorial Story Stack (zero opaque boxes!) */}
          <div className="max-w-lg space-y-5 pointer-events-auto">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs tracking-[0.22em] text-[#E59A4D]">
                {activeChapter.code} / 05
              </span>
              <span className="h-px w-8 bg-[#E59A4D]/50" />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-stone-400">
                {activeChapter.kicker}
              </span>
            </div>

            <h1 className="font-serif text-5xl sm:text-7xl leading-[0.96] tracking-[-0.02em] text-stone-50">
              {scrambledTitle}
            </h1>

            <p className="max-w-md text-sm sm:text-base leading-relaxed text-stone-300">
              {activeChapter.sub}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <LightsDownButton
                label={activeChapter.cta}
                reduced={Boolean(reduced)}
                onTrigger={() => triggerDive(activeChapter.action)}
              />
              {activeChapter.action !== 'multiplayer' && (
                <button
                  type="button"
                  onClick={() => triggerDive('multiplayer')}
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs uppercase tracking-[0.14em] text-stone-300 hover:text-[#E59A4D] transition-colors cursor-pointer"
                >
                  <Users size={13} aria-hidden="true" />
                  Watch with friends
                </button>
              )}
            </div>
          </div>

          {/* Right: Focused 3D Cluster or Clicked Star Macro Inspection Card */}
          <AnimatePresence mode="wait">
            {selectedStar ? (
              <motion.aside
                key={`star-${selectedStar.id}`}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                className="pointer-events-auto hidden md:block w-72 rounded-2xl border border-[#E59A4D]/50 bg-[#12100E]/90 p-4 backdrop-blur-md space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#E59A4D]">
                    3D Star Selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedStar(null)}
                    aria-label="Close star panel"
                    className="text-stone-400 hover:text-stone-100 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="flex gap-3 items-start">
                  {selectedStar.posterPath && (
                    <img
                      src={`https://image.tmdb.org/t/p/w185${selectedStar.posterPath}`}
                      alt={selectedStar.title}
                      className="w-16 shrink-0 aspect-[2/3] rounded-lg object-cover poster-lift"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl leading-snug text-stone-50">
                      {selectedStar.title}
                    </h2>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {selectedStar.year ?? '—'} · {selectedStar.genre}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerDive('console', {
                      seedMovie: {
                        id: selectedStar.id,
                        title: selectedStar.title,
                        year: selectedStar.year,
                        posterUrl: selectedStar.posterPath
                          ? `https://image.tmdb.org/t/p/w342${selectedStar.posterPath}`
                          : null,
                      },
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E59A4D] px-3 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F0AE68] transition-colors cursor-pointer"
                >
                  <Sparkles size={13} aria-hidden="true" />
                  Seed tonight from this film
                </button>
              </motion.aside>
            ) : focusedCluster ? (
              <motion.aside
                key={`cluster-${focusedCluster.id}`}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                className="pointer-events-auto hidden md:block w-72 rounded-2xl border border-[#E59A4D]/50 bg-[#12100E]/90 p-4 backdrop-blur-md space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#E59A4D]">
                    Cluster · {focusedCluster.count} Films
                  </span>
                  <button
                    type="button"
                    onClick={() => setFocusedClusterId(null)}
                    aria-label="Close cluster inspection"
                    className="text-stone-400 hover:text-stone-100 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <h2 className="font-serif text-2xl text-stone-50">{focusedCluster.label}</h2>
                <p className="text-xs leading-relaxed text-stone-300">
                  {focusedCluster.description}
                </p>
                {focusedCluster.flagship && (
                  <div className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2">
                    {focusedCluster.flagship.posterUrl && (
                      <img
                        src={focusedCluster.flagship.posterUrl}
                        alt=""
                        className="h-11 w-7.5 shrink-0 rounded-xs object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-stone-400">
                        Anchor Film
                      </p>
                      <p className="truncate font-serif text-sm text-stone-100">
                        {focusedCluster.flagship.title} ({focusedCluster.flagship.year})
                      </p>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => triggerDive('console', { moodPreset: focusedCluster.id })}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E59A4D] px-3 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F0AE68] transition-colors cursor-pointer"
                >
                  Calibrate {focusedCluster.label}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </motion.aside>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Bottom Chapter Scrubber Rail */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-4 border-t border-stone-800/80 pt-4">
          <nav aria-label="Cinema Stage chapters" className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {CHAPTERS.map((ch, idx) => {
              const active = idx === chapter;
              return (
                <button
                  key={ch.code}
                  type="button"
                  onClick={() => {
                    setFocusedClusterId(null);
                    cinemaAudio.cameraSwoop();
                    setChapter(idx);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono uppercase tracking-[0.14em] transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E59A4D] text-[#141210] font-semibold'
                      : 'text-stone-400 hover:bg-stone-800/80 hover:text-stone-100'
                  }`}
                >
                  <span>{ch.code}</span>
                  <span className="hidden sm:inline">{ch.title}</span>
                </button>
              );
            })}
          </nav>

          <p className="hidden md:block font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">
            Scroll or click reticles to explore · Click any bright star to seed
          </p>
        </div>
      </main>
    </div>
  );
}
