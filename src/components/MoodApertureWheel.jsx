import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../context/language';
import { cinemaAudio } from '../utils/cinemaFx';

const MOOD_GELS = {
  open: { gelCode: 'GEL 00 · 5600K', hex: '#E59A4D', glow: 'rgba(229, 154, 77, 0.32)' },
  cozy: { gelCode: 'GEL 01 · 3200K AMBER', hex: '#F59E0B', glow: 'rgba(245, 158, 11, 0.34)' },
  tense: { gelCode: 'GEL 02 · NOIR CRIMSON', hex: '#EF4444', glow: 'rgba(239, 68, 68, 0.32)' },
  'mind-bending': { gelCode: 'GEL 03 · ULTRAVIOLET', hex: '#A855F7', glow: 'rgba(168, 85, 247, 0.34)' },
  laugh: { gelCode: 'GEL 04 · MARIGOLD', hex: '#FACC15', glow: 'rgba(250, 204, 21, 0.30)' },
  prestige: { gelCode: 'GEL 05 · SILVER HALIDE', hex: '#D97706', glow: 'rgba(217, 119, 6, 0.34)' },
  'late-night': { gelCode: 'GEL 06 · NEON CYAN', hex: '#22D3EE', glow: 'rgba(34, 211, 238, 0.32)' },
  international: { gelCode: 'GEL 07 · FESTIVAL GREEN', hex: '#10B981', glow: 'rgba(16, 185, 129, 0.32)' },
};

// Mechanical 8-blade cinema camera iris that performs a crisp shutter snap whenever `snapKey` changes.
function MechanicalIris({ snapKey, hex, reduced }) {
  const blades = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    >
      <motion.g
        key={snapKey}
        initial={reduced ? false : { rotate: -26, scale: 0.72, opacity: 0.95 }}
        animate={{ rotate: 0, scale: 1.08, opacity: 0.45 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        style={{ originX: '60px', originY: '60px' }}
      >
        {blades.map((deg) => (
          <path
            key={deg}
            d="M60 4 L92 16 L76 46 L48 26 Z"
            fill="#0D0C0A"
            stroke={hex}
            strokeOpacity="0.45"
            strokeWidth="0.9"
            transform={`rotate(${deg} 60 60)`}
          />
        ))}
      </motion.g>
      {/* Inner optical reticle ring */}
      <circle
        cx="60"
        cy="60"
        r="54"
        fill="none"
        stroke={hex}
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeDasharray="6 4"
      />
    </svg>
  );
}

// Rotating Anamorphic Color-Grade Filter Turret & Mechanical Aperture Wheel for Mood selection.
export default function MoodApertureWheel({
  moodPresets = [],
  selectedMood = null,
  onSelectMood,
  showcaseFilms = [],
  seedSlot = null, // Optional inline Seed Film input rendered in the turret header
  sectionLabel = '02 · Mood & Seed Anchor',
}) {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const [snapCount, setSnapCount] = useState(0);

  const cards = useMemo(() => {
    const fallbackPosters = showcaseFilms.map((f) => f.posterUrl).filter(Boolean).slice(0, 3);
    return [
      {
        id: null,
        key: 'open',
        code: '00',
        label: t('moods.open'),
        shortTag: t('moodTag.open'),
        description: t('moodDesc.open'),
        previewPosters: fallbackPosters,
        gel: MOOD_GELS.open,
      },
      ...moodPresets.map((m, idx) => ({
        ...m,
        key: m.id,
        code: String(idx + 1).padStart(2, '0'),
        label: t(`moods.${m.id}`) !== `moods.${m.id}` ? t(`moods.${m.id}`) : m.label,
        shortTag: t(`moodTag.${m.id}`) !== `moodTag.${m.id}` ? t(`moodTag.${m.id}`) : m.shortTag,
        description: t(`moodDesc.${m.id}`) !== `moodDesc.${m.id}` ? t(`moodDesc.${m.id}`) : m.description,
        previewPosters: m.previewPosters?.length ? m.previewPosters : fallbackPosters,
        gel: MOOD_GELS[m.id] || MOOD_GELS.open,
      })),
    ];
  }, [moodPresets, showcaseFilms, t]);

  if (!moodPresets.length) return null;

  const activeIdx = Math.max(0, cards.findIndex((c) => c.id === selectedMood));
  const activeCard = cards[activeIdx] || cards[0];
  const stepDeg = 360 / cards.length;
  const wheelRotation = -activeIdx * stepDeg;

  function chooseMood(card) {
    if (card.id === selectedMood) return;
    cinemaAudio.shutterClick(840);
    setSnapCount((c) => c + 1);
    onSelectMood(card.id);
  }

  function stepMood(delta) {
    const next = cards[(activeIdx + delta + cards.length) % cards.length];
    if (next) chooseMood(next);
  }

  const posters = activeCard.previewPosters || [];
  const lensPoster = posters[0] || showcaseFilms[0]?.posterUrl || null;

  return (
    <section
      aria-labelledby="mood-turret-heading"
      className="relative overflow-hidden rounded-3xl bg-[#EFE9DD] text-stone-900 ring-1 ring-[#DDD4C4] shadow-lg dark:bg-[#100E0C] dark:text-stone-100 dark:ring-white/10 dark:shadow-2xl transition-colors"
    >
      {/* Dynamic Color-Grade Ambient Cinema Gel Wash */}
      <motion.div
        aria-hidden="true"
        animate={{
          background: `radial-gradient(ellipse 68% 62% at 24% 48%, ${activeCard.gel.glow} 0%, transparent 72%)`,
        }}
        transition={{ duration: reduced ? 0 : 0.45 }}
        className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-100"
      />

      {/* Top Optical Turret Bar + Inline Seed Film Search Slot */}
      <div className="relative z-20 flex flex-col gap-2.5 border-b border-[#DFD7C8] px-5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2 w-2 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: activeCard.gel.hex,
              boxShadow: `0 0 10px ${activeCard.gel.hex}`,
            }}
            aria-hidden="true"
          />
          <h2
            id="mood-turret-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B86426] dark:text-[#E59A4D]"
          >
            {sectionLabel}
          </h2>
        </div>

        {seedSlot && <div className="w-full sm:w-64">{seedSlot}</div>}
      </div>

      {/* Main Split Turret Stage: Rotating Lens Aperture (Left) + Color-Grade Readout & Fanning Posters (Right) */}
      <div className="relative z-10 grid items-center gap-6 px-5 py-6 md:grid-cols-[248px_1fr]">
        {/* LEFT: Interactive 360° Rotating Cinema Aperture Wheel */}
        <div className="relative mx-auto flex h-[236px] w-[236px] items-center justify-center select-none">
          {/* Fixed 12-o'clock Tungsten Index Pointer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-1 left-1/2 z-30 -translate-x-1/2 flex flex-col items-center"
          >
            <span
              className="h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent transition-colors duration-300"
              style={{ borderTopColor: activeCard.gel.hex }}
            />
          </div>

          {/* Outer Knurled Rotating Barrel Ring with 48 Precision Degree Ticks */}
          <motion.div
            animate={reduced ? undefined : { rotate: wheelRotation }}
            transition={{ type: 'spring', stiffness: 210, damping: 24 }}
            className="absolute inset-0 rounded-full border border-[#D4CBB9] bg-gradient-to-b from-white/75 to-[#E5DDD0]/80 shadow-inner dark:border-white/15 dark:from-white/[0.05] dark:to-black/30"
          >
            <svg viewBox="0 0 236 236" className="h-full w-full" aria-hidden="true">
              {Array.from({ length: 48 }).map((_, i) => {
                const a = (i / 48) * Math.PI * 2 - Math.PI / 2;
                const major = i % 6 === 0;
                const r1 = major ? 105 : 110;
                const r2 = 116;
                return (
                  <line
                    key={i}
                    x1={118 + Math.cos(a) * r1}
                    y1={118 + Math.sin(a) * r1}
                    x2={118 + Math.cos(a) * r2}
                    y2={118 + Math.sin(a) * r2}
                    stroke="currentColor"
                    strokeOpacity={major ? 0.55 : 0.22}
                    strokeWidth={major ? 1.4 : 0.9}
                    className="text-stone-700 dark:text-stone-300"
                  />
                );
              })}
            </svg>

            {/* 8 Clickable Orbital Filter Detent Stops Mounted Directly on the Wheel */}
            {cards.map((card, idx) => {
              const angleRad = (idx * stepDeg - 90) * (Math.PI / 180);
              const radius = 92;
              const x = 118 + Math.cos(angleRad) * radius;
              const y = 118 + Math.sin(angleRad) * radius;
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => chooseMood(card)}
                  title={card.label}
                  aria-label={`${card.label} (${card.code})`}
                  style={{
                    left: `${x}px`,
                    top: `${y}px`,
                    transform: `translate(-50%, -50%) rotate(${reduced ? 0 : -wheelRotation}deg)`,
                  }}
                  className={`absolute z-20 flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[9px] font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D] ${
                    isSelected
                      ? 'scale-115 bg-stone-900 text-stone-50 shadow-lg dark:bg-stone-950'
                      : 'border-[#D4CBB9] bg-[#FAF6EE]/95 text-stone-600 hover:border-stone-500 hover:text-stone-950 dark:border-white/15 dark:bg-[#161412]/90 dark:text-stone-400 dark:hover:border-white/40 dark:hover:text-stone-100'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full"
                    style={
                      isSelected
                        ? {
                            border: `1.5px solid ${card.gel.hex}`,
                            boxShadow: `0 0 12px ${card.gel.glow}`,
                          }
                        : undefined
                    }
                  />
                  <span className="relative z-10">{card.code}</span>
                </button>
              );
            })}
          </motion.div>

          {/* Center Cinema Glass Aperture Lens + Crossfading Poster + Mechanical 8-Blade Iris */}
          <div className="relative z-10 h-[126px] w-[126px] overflow-hidden rounded-full bg-stone-950 ring-2 ring-white/15 shadow-[0_0_40px_rgba(0,0,0,0.9)]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeCard.key}
                initial={reduced ? false : { opacity: 0, scale: 1.12 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.28 }}
                className="relative h-full w-full"
              >
                {lensPoster && (
                  <img
                    src={lensPoster}
                    alt=""
                    className="h-full w-full object-cover opacity-85"
                  />
                )}
                {/* Color-grade optical gel tint + horizontal anamorphic lens flare */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 mix-blend-color opacity-45"
                  style={{ backgroundColor: activeCard.gel.hex }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 opacity-50 blur-md"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${activeCard.gel.hex}, transparent)`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-radial from-transparent via-transparent to-black/75"
                />
              </motion.div>
            </AnimatePresence>

            <MechanicalIris
              snapKey={`${activeCard.key}-${snapCount}`}
              hex={activeCard.gel.hex}
              reduced={Boolean(reduced)}
            />
          </div>
        </div>

        {/* RIGHT: Active Color-Grade Spec Readout + Fanning Cinema Posters */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] transition-colors duration-300"
              style={{ color: activeCard.gel.hex }}
            >
              {activeCard.gel.gelCode} · {Math.round(activeIdx * stepDeg)}°
            </span>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepMood(-1)}
                aria-label="Previous mood"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D8CFC0] text-stone-700 hover:border-[#B86426] hover:text-[#B86426] dark:border-white/12 dark:text-stone-300 dark:hover:border-[#E59A4D]/60 dark:hover:text-[#E59A4D] transition-colors cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => stepMood(1)}
                aria-label="Next mood"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D8CFC0] text-stone-700 hover:border-[#B86426] hover:text-[#B86426] dark:border-white/12 dark:text-stone-300 dark:hover:border-[#E59A4D]/60 dark:hover:text-[#E59A4D] transition-colors cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeCard.key}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <h3 className="font-serif text-2xl sm:text-3xl leading-tight text-stone-900 dark:text-stone-50">
                  {activeCard.label}
                </h3>
                <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300 max-w-sm">
                  {activeCard.description}
                </p>
              </div>

              {/* Fanning 2-3 Real Movie Poster Prints for the Active Mood */}
              {posters.length > 0 && (
                <div className="relative flex h-24 w-28 shrink-0 items-center justify-center" aria-hidden="true">
                  {posters.slice(0, 3).map((src, i) => {
                    const count = Math.min(3, posters.length);
                    const rot = count === 1 ? 0 : i === 0 ? -10 : i === 1 ? 8 : 0;
                    const tx = count === 1 ? 0 : i === 0 ? -18 : i === 1 ? 18 : 0;
                    const z = i === 2 ? 30 : i === 1 ? 20 : 10;
                    return (
                      <motion.div
                        key={src}
                        initial={reduced ? false : { rotate: 0, x: 0, scale: 0.88, opacity: 0 }}
                        animate={{ rotate: rot, x: tx, scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 340, damping: 24, delay: i * 0.04 }}
                        style={{ zIndex: z }}
                        className="absolute h-[88px] w-[58px] overflow-hidden rounded-md bg-stone-900 shadow-lg ring-1 ring-white/20"
                      >
                        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Direct 1-Click Optical Gel Index Strip (All 8 Moods Clearly Readable & Clickable) */}
          <div
            role="radiogroup"
            aria-label="Mood presets"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-[#DFD7C8] dark:border-white/10"
          >
            {cards.map((card) => {
              const active = card.id === selectedMood;
              return (
                <button
                  key={card.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => chooseMood(card)}
                  className={`group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-stone-50 shadow-xs dark:border-white/30 dark:bg-white/10 dark:text-stone-50'
                      : 'border-[#DFD7C8] bg-white/60 text-stone-700 hover:border-stone-400 hover:bg-white hover:text-stone-950 dark:border-white/8 dark:bg-white/[0.02] dark:text-stone-400 dark:hover:border-white/20 dark:hover:bg-white/[0.06] dark:hover:text-stone-100'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full transition-transform group-hover:scale-125"
                    style={{
                      backgroundColor: card.gel.hex,
                      boxShadow: active ? `0 0 8px ${card.gel.hex}` : 'none',
                    }}
                  />
                  <span className="truncate text-[11px] font-medium">{card.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
