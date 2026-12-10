import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import TasteFingerprint from './TasteFingerprint';

// Brief ~800ms theatrical "House Lights Down — Projecting Tonight's Programme"
// convergence screen shown between the final calibration choice and the Hero reveal.
export default function ProjectorReveal({ fingerprint = null, title = 'Projecting tonight’s programme' }) {
  const reduced = useReducedMotion();

  return (
    <div className="min-h-dvh ambient-bg grid place-items-center px-4">
      <motion.div
        initial={reduced ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, scale: 1.03 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="programme-card film-gate relative w-full max-w-sm rounded-3xl px-8 py-9 text-center space-y-4 overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#B86426]/10 to-transparent dark:from-[#E59A4D]/12"
        />
        <div className="relative flex justify-center">
          <TasteFingerprint axes={fingerprint} variant="compact" />
        </div>
        <div className="relative space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-tungsten">
            Vector Locked
          </p>
          <h2 className="font-serif text-2xl text-stone-900 dark:text-stone-50">
            {title}
          </h2>
        </div>
        {!reduced && (
          <div className="relative mx-auto h-1 w-40 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '0%' }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full rounded-full bg-tungsten"
            />
          </div>
        )}
      </motion.div>
    </div>
  );
}
