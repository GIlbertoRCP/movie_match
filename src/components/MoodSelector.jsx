import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../context/language';
import { mutedText } from './ui';

// Bespoke kinetic SVG emblems for each cinema mood.
// Drawn in 1.5px monochrome ink; animate smoothly on hover or active state.
function MoodEmblem({ id, active, hovered, reduced }) {
  const animate = !reduced && (active || hovered);

  switch (id) {
    case 'cozy':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <motion.g
            animate={animate ? { rotate: 45, scale: [1, 1.08, 1] } : { rotate: 0, scale: 1 }}
            transition={{ duration: 1.6, repeat: animate ? Infinity : 0, repeatType: 'reverse', ease: 'easeInOut' }}
            style={{ originX: '12px', originY: '12px' }}
          >
            <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
          </motion.g>
        </svg>
      );

    case 'tense':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <motion.path
            d="M2.5 12h4l2.2-6 3.6 12 2.4-6h6.8"
            animate={animate ? { pathLength: [0.35, 1, 1], opacity: [0.6, 1, 1] } : { pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'mind-bending':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <motion.ellipse
            cx="12"
            cy="12"
            rx="8.5"
            ry="4.2"
            animate={animate ? { rotate: 180 } : { rotate: 0 }}
            transition={{ duration: 3.2, repeat: animate ? Infinity : 0, ease: 'linear' }}
            style={{ originX: '12px', originY: '12px' }}
          />
          <motion.ellipse
            cx="12"
            cy="12"
            rx="8.5"
            ry="4.2"
            transform="rotate(60 12 12)"
            animate={animate ? { rotate: -120 } : { rotate: 60 }}
            transition={{ duration: 3.8, repeat: animate ? Infinity : 0, ease: 'linear' }}
            style={{ originX: '12px', originY: '12px' }}
          />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        </svg>
      );

    case 'laugh':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <motion.path
            d="M12 3.5l1.6 4.4L18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6L12 3.5z"
            animate={animate ? { scale: [1, 1.14, 1], rotate: [0, 12, 0] } : { scale: 1, rotate: 0 }}
            transition={{ duration: 1.1, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
            style={{ originX: '12px', originY: '9.5px' }}
          />
          <motion.path
            d="M18.2 15.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"
            animate={animate ? { scale: [0.85, 1.15, 0.85] } : { scale: 1 }}
            transition={{ duration: 1.1, delay: 0.25, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
            style={{ originX: '18.2px', originY: '17.7px' }}
          />
        </svg>
      );

    case 'prestige':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
          <motion.path
            d="M8.5 5.5v13M15.5 5.5v13"
            animate={animate ? { opacity: [0.45, 1, 0.45] } : { opacity: 0.8 }}
            transition={{ duration: 1.6, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
          />
          <motion.circle
            cx="12"
            cy="12"
            r="2.2"
            animate={animate ? { scale: [1, 1.22, 1] } : { scale: 1 }}
            transition={{ duration: 1.4, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
            style={{ originX: '12px', originY: '12px' }}
          />
        </svg>
      );

    case 'late-night':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <motion.path
            d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"
            animate={animate ? { rotate: [-6, 6, -6] } : { rotate: 0 }}
            transition={{ duration: 2.2, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
            style={{ originX: '12px', originY: '12px' }}
          />
          <motion.circle
            cx="17.5"
            cy="6.5"
            r="1"
            fill="currentColor"
            animate={animate ? { opacity: [0.3, 1, 0.3], scale: [0.8, 1.3, 0.8] } : { opacity: 0.8, scale: 1 }}
            transition={{ duration: 1.3, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'international':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.8 12h16.4" />
          <motion.ellipse
            cx="12"
            cy="12"
            rx="4"
            ry="8.5"
            animate={animate ? { rx: [4, 1.6, 6.2, 4] } : { rx: 4 }}
            transition={{ duration: 2.6, repeat: animate ? Infinity : 0, ease: 'easeInOut' }}
          />
        </svg>
      );

    default:
      // "Any Mood" — open cinema aperture / compass
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <motion.polygon
            points="15.5,8.5 13.4,13.4 8.5,15.5 10.6,10.6"
            animate={animate ? { rotate: 90 } : { rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            style={{ originX: '12px', originY: '12px' }}
          />
        </svg>
      );
  }
}

// Peeking mini-poster pair that fans apart smoothly on hover or selection.
function MiniPosterFan({ posters = [], active, hovered, reduced }) {
  if (!posters.length) return null;
  const open = active || hovered;
  const [p1, p2] = posters;

  return (
    <div className="relative h-11 w-11 shrink-0" aria-hidden="true">
      {p2 && (
        <motion.div
          animate={
            reduced
              ? undefined
              : open
                ? { rotate: 11, x: 5, y: -2, scale: 1.04 }
                : { rotate: 5, x: 2, y: 1, scale: 1 }
          }
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          className="absolute right-0 top-0.5 h-10 w-7 overflow-hidden rounded-[5px] bg-stone-300 dark:bg-stone-700 shadow-sm ring-1 ring-black/10 dark:ring-white/10"
        >
          <img src={p2} alt="" className="h-full w-full object-cover" loading="lazy" />
        </motion.div>
      )}
      {p1 && (
        <motion.div
          animate={
            reduced
              ? undefined
              : open
                ? { rotate: -10, x: -4, y: -3, scale: 1.06 }
                : { rotate: -4, x: 0, y: 0, scale: 1 }
          }
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          className="absolute right-2.5 top-0 h-10 w-7 overflow-hidden rounded-[5px] bg-stone-300 dark:bg-stone-700 shadow-md ring-1 ring-black/15 dark:ring-white/15"
        >
          <img src={p1} alt="" className="h-full w-full object-cover" loading="lazy" />
        </motion.div>
      )}
    </div>
  );
}

export default function MoodSelector({
  moodPresets = [],
  selectedMood = null,
  onSelectMood,
  compact = false,
  hideHeader = false,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const reduced = useReducedMotion();
  const { t } = useLanguage();

  if (!moodPresets.length) return null;

  const cards = [
    {
      id: null,
      code: '00',
      label: t('moods.open'),
      shortTag: 'Explore broadly',
      description: 'Let 6 pairwise rounds discover your mood from scratch',
      previewPosters: [],
    },
    ...moodPresets.map((m, idx) => ({
      ...m,
      label: t(`moods.${m.id}`) !== `moods.${m.id}` ? t(`moods.${m.id}`) : m.label,
      code: String(idx + 1).padStart(2, '0'),
    })),
  ];

  const activeCard = cards.find((c) => c.id === selectedMood) || cards[0];

  return (
    <div className="space-y-3">
      {!hideHeader && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${mutedText}`}>
            Set tonight&apos;s mood
          </span>
          <span className={`text-xs ${mutedText}`}>{activeCard.description}</span>
        </div>
      )}

      {/* Symmetric 2x4 Editorial Screening Vignette Grid */}
      <div
        className={`grid gap-2.5 ${
          compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'
        }`}
        role="radiogroup"
        aria-label="Mood presets"
      >
        {cards.map((card) => {
          const key = card.id ?? 'open';
          const active = selectedMood === card.id;
          const hovered = hoveredId === key;

          return (
            <motion.button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelectMood(card.id)}
              onMouseEnter={() => setHoveredId(key)}
              onMouseLeave={() => setHoveredId(null)}
              whileHover={reduced ? undefined : { y: -2 }}
              whileTap={reduced ? undefined : { scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl p-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
                active
                  ? 'text-stone-50 dark:text-stone-900'
                  : 'bg-[#F3EFE6] text-stone-900 hover:bg-[#EAE3D5] dark:bg-[#221F1C] dark:text-stone-100 dark:hover:bg-[#2B2723]'
              }`}
            >
              {/* Liquid shared-element ink fill glides between mood cards */}
              {active && (
                <motion.span
                  layoutId={compact ? 'mood-active-bg-compact' : 'mood-active-bg'}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 380, damping: 32 }
                  }
                  className="absolute inset-0 rounded-2xl bg-stone-900 ring-1 ring-inset ring-[#E59A4D]/45 dark:bg-stone-100 dark:ring-[#B86426]/45"
                  aria-hidden="true"
                />
              )}

              {/* Top Row: Kinetic Emblem + Programme Number & Fanning Mini-Posters */}
              <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                <div className="flex flex-col gap-1">
                  <span
                    className={`font-serif text-[11px] tabular-nums ${
                      active ? 'opacity-65' : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {card.code}
                  </span>
                  <div className={active ? 'text-[#E59A4D] dark:text-[#B86426]' : 'text-stone-800 dark:text-stone-200'}>
                    <MoodEmblem id={card.id} active={active} hovered={hovered} reduced={reduced} />
                  </div>
                </div>

                {card.previewPosters?.length > 0 && (
                  <MiniPosterFan
                    posters={card.previewPosters}
                    active={active}
                    hovered={hovered}
                    reduced={reduced}
                  />
                )}
              </div>

              {/* Bottom Row: Editorial Serif Title + Short Vibe Tag */}
              <div className="relative z-10 mt-3 pt-1">
                <p className="font-serif text-base sm:text-[17px] leading-tight">
                  {card.label}
                </p>
                <p
                  className={`mt-0.5 text-[11px] leading-snug ${
                    active ? 'opacity-75' : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {card.shortTag}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
