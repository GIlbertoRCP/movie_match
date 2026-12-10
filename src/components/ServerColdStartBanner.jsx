import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BACKEND_API } from '../config';
import { Loader2, CheckCircle2, X } from 'lucide-react';

// Monitors backend availability on boot (especially Render free-tier cold starts).
// Polls /api/health until the server responds 200 OK, then dispatches 'mm:server-ready'
// so the 3D Poster Vault, providers, and showcase automatically populate with zero manual refresh.
export default function ServerColdStartBanner() {
  const [isWaking, setIsWaking] = useState(false);
  const [isReady, setIsReady] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let slowTimer;
    let retryTimer;
    let hideTimer;
    let active = true;
    let hadDelayOrFailure = false;

    async function probe() {
      if (!active) return;

      slowTimer = setTimeout(() => {
        if (active) {
          hadDelayOrFailure = true;
          setIsWaking(true);
          setIsReady(false);
        }
      }, 2500);

      try {
        const res = await fetch(`${BACKEND_API}/health`, { cache: 'no-store' });
        clearTimeout(slowTimer);

        if (res.ok && active) {
          setIsReady(true);
          if (hadDelayOrFailure) {
            window.dispatchEvent(new CustomEvent('mm:server-ready'));
            hideTimer = setTimeout(() => {
              if (active) setIsWaking(false);
            }, 2200);
          } else {
            setIsWaking(false);
          }
          return;
        }
      } catch {
        clearTimeout(slowTimer);
      }

      // Server is still spinning up (502 / network error) — show waking banner and retry.
      if (active) {
        hadDelayOrFailure = true;
        setIsWaking(true);
        setIsReady(false);
        retryTimer = setTimeout(probe, 3000);
      }
    }

    probe();

    return () => {
      active = false;
      clearTimeout(slowTimer);
      clearTimeout(retryTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!isWaking || dismissed) return null;

  return (
    <AnimatePresence>
      <motion.div
        id="server-cold-start-banner"
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -50, opacity: 0 }}
        className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] p-3.5 rounded-2xl bg-stone-900/95 dark:bg-stone-100/95 text-stone-100 dark:text-stone-900 backdrop-blur-xl border border-stone-700/60 dark:border-stone-300/60 shadow-2xl flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-stone-800 dark:bg-stone-200 border border-stone-700 dark:border-stone-300 text-stone-300 dark:text-stone-700 flex-shrink-0">
            {!isReady ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#E59A4D] dark:text-[#B86426]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-700" />
            )}
          </div>

          <div>
            <h4 className="text-xs font-serif font-normal text-stone-100 dark:text-stone-900 flex items-center gap-1.5">
              {!isReady ? 'Waking Up Movie Server…' : 'Server Connected!'}
            </h4>
            <p className="text-[11px] font-sans font-light text-stone-400 dark:text-stone-600">
              {!isReady
                ? 'Spinning up from sleep (~30s on free hosting). Content will load automatically.'
                : 'Backend active & ready'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            setIsWaking(false);
          }}
          className="p-1.5 rounded-full bg-stone-800/80 dark:bg-stone-200/80 hover:bg-stone-700 dark:hover:bg-stone-300 text-stone-400 dark:text-stone-600 hover:text-stone-100 dark:hover:text-stone-900 border border-stone-700/60 dark:border-stone-300/60 transition-colors flex-shrink-0 cursor-pointer"
          title="Dismiss Banner"
          aria-label="Dismiss cold start banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
