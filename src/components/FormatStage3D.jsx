import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../context/language';
import { cinemaAudio } from '../utils/cinemaFx';

// Kinetic SVG 1: Spinning dual-spool 35mm cinema reel + 6-round pulse strip.
function QuickReelGraphic({ active, hovered, reduced }) {
  const spin = !reduced && (active || hovered);
  return (
    <svg viewBox="0 0 180 86" className="h-20 w-full" fill="none" aria-hidden="true">
      {/* Film strip track connecting reels */}
      <path
        d="M52 56 H128"
        stroke="currentColor"
        strokeOpacity={active ? 0.55 : 0.25}
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      {/* 6 calibration pulse nodes */}
      {[62, 74, 86, 98, 110, 122].map((cx, idx) => (
        <motion.circle
          key={cx}
          cx={cx}
          cy={56}
          r={active ? 2.4 : 1.7}
          fill={active ? '#E59A4D' : 'currentColor'}
          animate={
            spin
              ? { opacity: [0.25, 1, 0.25], scale: [0.85, 1.35, 0.85] }
              : { opacity: active ? 0.9 : 0.35, scale: 1 }
          }
          transition={{ duration: 1.4, delay: idx * 0.14, repeat: spin ? Infinity : 0, ease: 'easeInOut' }}
        />
      ))}

      {/* Left 35mm Reel */}
      <motion.g
        animate={spin ? { rotate: 360 } : { rotate: 0 }}
        transition={{ duration: 5.5, repeat: spin ? Infinity : 0, ease: 'linear' }}
        style={{ originX: '48px', originY: '38px' }}
      >
        <circle cx="48" cy="38" r="22" stroke="currentColor" strokeOpacity={active ? 0.85 : 0.38} strokeWidth="1.4" />
        <circle cx="48" cy="38" r="14" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="4 3" />
        <circle cx="48" cy="38" r="4.5" stroke={active ? '#E59A4D' : 'currentColor'} strokeWidth="1.5" />
        {[0, 90, 180, 270].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={48 + Math.cos(rad) * 11.5}
              cy={38 + Math.sin(rad) * 11.5}
              r="3"
              stroke="currentColor"
              strokeOpacity={active ? 0.7 : 0.3}
              strokeWidth="1.1"
            />
          );
        })}
      </motion.g>

      {/* Right 35mm Reel */}
      <motion.g
        animate={spin ? { rotate: 360 } : { rotate: 0 }}
        transition={{ duration: 4.2, repeat: spin ? Infinity : 0, ease: 'linear' }}
        style={{ originX: '132px', originY: '38px' }}
      >
        <circle cx="132" cy="38" r="18" stroke="currentColor" strokeOpacity={active ? 0.85 : 0.38} strokeWidth="1.4" />
        <circle cx="132" cy="38" r="4" stroke={active ? '#E59A4D' : 'currentColor'} strokeWidth="1.5" />
        {[45, 165, 285].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={132 + Math.cos(rad) * 9.5}
              cy={38 + Math.sin(rad) * 9.5}
              r="2.6"
              stroke="currentColor"
              strokeOpacity={active ? 0.7 : 0.3}
              strokeWidth="1.1"
            />
          );
        })}
      </motion.g>

      {/* Upper gate shutter flash */}
      <path d="M84 22 L90 16 L96 22" stroke={active ? '#E59A4D' : 'currentColor'} strokeOpacity={active ? 0.9 : 0.35} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="90" y1="16" x2="90" y2="38" stroke={active ? '#E59A4D' : 'currentColor'} strokeOpacity={active ? 0.45 : 0.18} strokeWidth="1" strokeDasharray="2 2" />
    </svg>
  );
}

// Kinetic SVG 2: Multi-ring 384D Vector Gyroscope Radar for Deep Dive (10 rounds).
function DeepGyroGraphic({ active, hovered, reduced }) {
  const spin = !reduced && (active || hovered);
  return (
    <svg viewBox="0 0 180 86" className="h-20 w-full" fill="none" aria-hidden="true">
      {/* Crosshairs */}
      <line x1="42" y1="43" x2="138" y2="43" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="90" y1="7" x2="90" y2="79" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />

      {/* Outer precision degree ring */}
      <motion.g
        animate={spin ? { rotate: 360 } : { rotate: 0 }}
        transition={{ duration: 16, repeat: spin ? Infinity : 0, ease: 'linear' }}
        style={{ originX: '90px', originY: '43px' }}
      >
        <circle cx="90" cy="43" r="33" stroke="currentColor" strokeOpacity={active ? 0.55 : 0.25} strokeWidth="1.1" strokeDasharray="3 4" />
        {/* 10 precision round pips around the ring */}
        {Array.from({ length: 10 }).map((_, idx) => {
          const angle = (idx / 10) * Math.PI * 2;
          return (
            <circle
              key={idx}
              cx={90 + Math.cos(angle) * 33}
              cy={43 + Math.sin(angle) * 33}
              r={idx % 2 === 0 ? 2 : 1.4}
              fill={active ? '#E59A4D' : 'currentColor'}
              fillOpacity={active ? 0.9 : 0.4}
            />
          );
        })}
      </motion.g>

      {/* Tilted counter-rotating orbital ellipse */}
      <motion.ellipse
        cx="90"
        cy="43"
        rx="26"
        ry="12"
        stroke={active ? '#E59A4D' : 'currentColor'}
        strokeOpacity={active ? 0.85 : 0.35}
        strokeWidth="1.3"
        animate={spin ? { rotate: -360 } : { rotate: -22 }}
        transition={{ duration: 9, repeat: spin ? Infinity : 0, ease: 'linear' }}
        style={{ originX: '90px', originY: '43px' }}
      />

      {/* Second orbital ellipse */}
      <motion.ellipse
        cx="90"
        cy="43"
        rx="24"
        ry="10"
        stroke="currentColor"
        strokeOpacity={active ? 0.5 : 0.22}
        strokeWidth="1.1"
        animate={spin ? { rotate: 360 } : { rotate: 38 }}
        transition={{ duration: 7.5, repeat: spin ? Infinity : 0, ease: 'linear' }}
        style={{ originX: '90px', originY: '43px' }}
      />

      {/* Center locked target core */}
      <motion.circle
        cx="90"
        cy="43"
        r="5.5"
        stroke={active ? '#E59A4D' : 'currentColor'}
        strokeWidth="1.4"
        animate={spin ? { scale: [1, 1.25, 1] } : { scale: 1 }}
        transition={{ duration: 1.8, repeat: spin ? Infinity : 0, ease: 'easeInOut' }}
        style={{ originX: '90px', originY: '43px' }}
      />
      <circle cx="90" cy="43" r="2.2" fill={active ? '#E59A4D' : 'currentColor'} />
    </svg>
  );
}

// Kinetic SVG 3: Illuminated 8-Film Elimination Showdown Bracket Circuit.
function ShowdownBracketGraphic({ active, hovered, reduced }) {
  const pulse = !reduced && (active || hovered);
  return (
    <svg viewBox="0 0 180 86" className="h-20 w-full" fill="none" aria-hidden="true">
      {/* Left half: 4 seeds -> 2 QF -> 1 SF */}
      <path
        d="M16 14 H34 V28 H16 M34 21 H56 V43 H74 M16 58 H34 V72 H16 M34 65 H56 V43"
        stroke="currentColor"
        strokeOpacity={active ? 0.55 : 0.28}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right half: 4 seeds -> 2 QF -> 1 SF */}
      <path
        d="M164 14 H146 V28 H164 M146 21 H124 V43 H106 M164 58 H146 V72 H164 M146 65 H124 V43"
        stroke="currentColor"
        strokeOpacity={active ? 0.55 : 0.28}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Animated winning path trace */}
      <motion.path
        d="M16 14 H34 V21 H56 V43 H82"
        stroke="#E59A4D"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={
          pulse
            ? { pathLength: [0, 1, 1], opacity: [0.3, 1, 0.35] }
            : { pathLength: active ? 1 : 0, opacity: active ? 0.85 : 0 }
        }
        transition={{ duration: 1.9, repeat: pulse ? Infinity : 0, ease: 'easeInOut' }}
      />
      <motion.path
        d="M164 72 H146 V65 H124 V43 H98"
        stroke="#E59A4D"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={
          pulse
            ? { pathLength: [0, 1, 1], opacity: [0.3, 1, 0.35] }
            : { pathLength: active ? 1 : 0, opacity: active ? 0.85 : 0 }
        }
        transition={{ duration: 1.9, delay: 0.35, repeat: pulse ? Infinity : 0, ease: 'easeInOut' }}
      />

      {/* 8 seed pins */}
      {[
        [16, 14], [16, 28], [16, 58], [16, 72],
        [164, 14], [164, 28], [164, 58], [164, 72],
      ].map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="2.2"
          fill={active ? '#E59A4D' : 'currentColor'}
          fillOpacity={active ? 0.85 : 0.4}
        />
      ))}

      {/* Central Champion Crest */}
      <motion.g
        animate={pulse ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 1.5, repeat: pulse ? Infinity : 0, ease: 'easeInOut' }}
        style={{ originX: '90px', originY: '43px' }}
      >
        <circle
          cx="90"
          cy="43"
          r="12"
          fill={active ? 'rgba(229,154,77,0.16)' : 'rgba(255,255,255,0.03)'}
          stroke={active ? '#E59A4D' : 'currentColor'}
          strokeOpacity={active ? 1 : 0.35}
          strokeWidth="1.5"
        />
        <polygon
          points="90,36 92.2,40.4 97,41 93.4,44.3 94.3,49 90,46.7 85.7,49 86.6,44.3 83,41 87.8,40.4"
          fill={active ? '#E59A4D' : 'currentColor'}
          fillOpacity={active ? 1 : 0.5}
        />
      </motion.g>
    </svg>
  );
}

// Single 3D perspective monolith card with pointer-tracking specular sheen & backdrop film still.
function FormatMonolith({
  item,
  index,
  active,
  backdropUrl,
  reduced,
  modeTag,
  onSelect,
}) {
  const [hovered, setHovered] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const baseRotateY = active ? 0 : index === 0 ? 11 : index === 2 ? -11 : 0;
  const Graphic =
    item.id === 'quick'
      ? QuickReelGraphic
      : item.id === 'deep'
        ? DeepGyroGraphic
        : ShowdownBracketGraphic;

  function handlePointerMove(e) {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    setTilt({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 11,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  }

  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={() => {
        cinemaAudio.cameraSwoop();
        onSelect(item.id);
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
      }}
      onMouseMove={handlePointerMove}
      animate={
        reduced
          ? { opacity: active ? 1 : 0.78 }
          : {
              rotateY: hovered ? tilt.ry : baseRotateY,
              rotateX: hovered ? tilt.rx : 0,
              y: active ? -6 : hovered ? -3 : 2,
              scale: active ? 1.03 : hovered ? 0.99 : 0.95,
              opacity: active ? 1 : hovered ? 0.92 : 0.74,
            }
      }
      transition={{ type: 'spring', stiffness: 310, damping: 26 }}
      style={{ transformStyle: 'preserve-3d' }}
      className={`group relative flex min-h-[228px] flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D] ${
        active
          ? 'border-[#B86426]/80 bg-[#FAF6EE] text-stone-900 shadow-[0_18px_42px_-16px_rgba(184,100,38,0.34)] dark:border-[#E59A4D]/80 dark:bg-[#171411] dark:text-stone-50 dark:shadow-[0_20px_50px_-14px_rgba(229,154,77,0.34)]'
          : 'border-[#E2DACB] bg-[#F5EFE4]/90 text-stone-800 hover:border-stone-400 dark:border-white/10 dark:bg-[#13110F]/95 dark:text-stone-200 dark:hover:border-white/25'
      }`}
    >
      {/* Ambient ghosted cinema backdrop inside the monolith */}
      {backdropUrl && (
        <img
          src={backdropUrl}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            active
              ? 'opacity-[0.14] dark:opacity-[0.22]'
              : hovered
                ? 'opacity-[0.10] dark:opacity-[0.14]'
                : 'opacity-[0.06] dark:opacity-[0.08]'
          }`}
        />
      )}

      {/* Rich cinema vignette scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FAF6EE]/78 via-[#F6F0E4]/84 to-[#EFE8DA]/95 dark:from-[#0E0D0B]/70 dark:via-[#141210]/78 dark:to-[#0E0D0B]/95"
      />

      {/* Pointer-following optical tungsten sheen */}
      {!reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: active || hovered ? 1 : 0,
            background: `radial-gradient(circle 180px at ${tilt.gx}% ${tilt.gy}%, rgba(229, 154, 77, ${
              active ? 0.2 : 0.12
            }), transparent 70%)`,
          }}
        />
      )}

      {/* Crisp tungsten top catchlight bar */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] transition-opacity ${
          active
            ? 'bg-gradient-to-r from-transparent via-[#E59A4D] to-transparent opacity-100'
            : 'opacity-0'
        }`}
      />

      {/* Top row: Mode badge + Active indicator */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span
          className={`font-mono text-[10px] uppercase tracking-[0.18em] ${
            active ? 'text-[#B86426] dark:text-[#E59A4D]' : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          {modeTag}
        </span>
        {active ? (
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#B86426] text-stone-50 dark:bg-[#E59A4D] dark:text-[#11100E] shadow-xs">
            <Check size={11} strokeWidth={3} aria-hidden="true" />
          </span>
        ) : (
          <span className="h-2 w-2 rounded-full border border-stone-400/60 dark:border-white/25" aria-hidden="true" />
        )}
      </div>

      {/* Center: Living Animated Cinema Schematic */}
      <div
        className={`relative z-10 my-2 ${
          active ? 'text-stone-900 dark:text-stone-100' : 'text-stone-500 dark:text-stone-400'
        }`}
      >
        <Graphic active={active} hovered={hovered} reduced={reduced} />
      </div>

      {/* Bottom: Editorial Serif Title + Cadence Readout */}
      <div className="relative z-10 space-y-1">
        <p className="font-serif text-xl leading-tight text-stone-900 dark:text-stone-50">{item.title}</p>
        <p
          className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
            active ? 'text-[#B86426] dark:text-[#E59A4D]' : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          {item.meta}
        </p>
        <p className="text-[11px] leading-snug text-stone-600 dark:text-stone-300/90">{item.desc}</p>
      </div>
    </motion.button>
  );
}

export default function FormatStage3D({
  formats = [],
  selectedFormat = 'quick',
  onSelectFormat,
  showcaseFilms = [],
  sectionLabel = '01 · Session Format',
}) {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const activeIdx = Math.max(0, formats.findIndex((f) => f.id === selectedFormat));
  const spotlightPercent = activeIdx === 0 ? '16.7%' : activeIdx === 1 ? '50%' : '83.3%';
  const telemetryLine =
    selectedFormat === 'deep'
      ? t('desk.telemetryDeep')
      : selectedFormat === 'bracket'
        ? t('desk.telemetryBracket')
        : t('desk.telemetryQuick');

  function stepFormat(delta) {
    if (!formats.length) return;
    const next = formats[(activeIdx + delta + formats.length) % formats.length];
    if (next) {
      cinemaAudio.cameraSwoop();
      onSelectFormat?.(next.id);
    }
  }

  return (
    <section
      aria-labelledby="format-stage-heading"
      className="relative overflow-hidden rounded-3xl bg-[#EFE9DD] text-stone-900 ring-1 ring-[#DDD4C4] shadow-lg dark:bg-[#0D0C0A] dark:text-stone-100 dark:ring-white/10 dark:shadow-2xl transition-colors"
    >
      {/* Overhead Volumetric Tungsten Spotlight Beam that physically tracks the selected monolith */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{ left: spotlightPercent }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 210, damping: 26 }}
        className="pointer-events-none absolute -top-6 hidden sm:block h-[310px] w-[360px] -translate-x-1/2"
        style={{
          background:
            'conic-gradient(from 180deg at 50% 0%, transparent 142deg, rgba(229, 154, 77, 0.22) 174deg, rgba(255, 212, 160, 0.3) 180deg, rgba(229, 154, 77, 0.22) 186deg, transparent 218deg)',
          filter: 'blur(10px)',
        }}
      />

      {/* Projector Bay Top Rail */}
      <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[#DFD7C8] px-5 py-3 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#B86426] dark:bg-[#E59A4D] shadow-[0_0_8px_#E59A4D]" aria-hidden="true" />
          <h2
            id="format-stage-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B86426] dark:text-[#E59A4D]"
          >
            {sectionLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
            {t('desk.baySubtitle')}
          </span>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepFormat(-1)}
              aria-label="Previous format"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#D8CFC0] text-stone-700 hover:border-[#B86426] hover:text-[#B86426] dark:border-white/10 dark:text-stone-300 dark:hover:border-[#E59A4D]/60 dark:hover:text-[#E59A4D] transition-colors cursor-pointer"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => stepFormat(1)}
              aria-label="Next format"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#D8CFC0] text-stone-700 hover:border-[#B86426] hover:text-[#B86426] dark:border-white/10 dark:text-stone-300 dark:hover:border-[#E59A4D]/60 dark:hover:text-[#E59A4D] transition-colors cursor-pointer"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* 3D Perspective Stage */}
      <div
        className="relative z-10 px-4 pb-5 pt-6 sm:px-6"
        style={{ perspective: '1100px' }}
      >
        <div
          role="radiogroup"
          aria-label={sectionLabel}
          className="grid gap-3.5 sm:grid-cols-3"
        >
          {formats.map((item, idx) => {
            const bgFilm = showcaseFilms[idx] || showcaseFilms[0] || null;
            return (
              <FormatMonolith
                key={item.id}
                item={item}
                index={idx}
                active={selectedFormat === item.id}
                backdropUrl={bgFilm?.backdropUrl || bgFilm?.posterUrl || null}
                reduced={Boolean(reduced)}
                modeTag={t('desk.modeTag', { code: item.code })}
                onSelect={onSelectFormat}
              />
            );
          })}
        </div>

        {/* Subtle glowing stage reflection horizon underneath active monolith */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ left: spotlightPercent }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 210, damping: 26 }}
          className="pointer-events-none absolute bottom-1 hidden sm:block h-1.5 w-44 -translate-x-1/2 rounded-full bg-[#E59A4D]/45 blur-md"
        />
      </div>

      {/* Bottom Mechanical Telemetry Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-t border-[#DFD7C8] bg-[#E8E0D1]/70 px-5 py-2 font-mono text-[10px] tracking-[0.14em] text-stone-600 dark:border-white/8 dark:bg-black/40 dark:text-stone-400">
        <span className="truncate">{telemetryLine}</span>
        <span className="shrink-0 text-[#B86426] dark:text-[#E59A4D]">0{activeIdx + 1} / 0{formats.length}</span>
      </div>
    </section>
  );
}
