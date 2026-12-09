import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Check, Clock, Copy, Film, Loader2, Sparkles, X } from 'lucide-react';
import { secondaryButton, tagChip, tungstenButton, mutedText } from './ui';

function formatHours(minutes) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m total` : `${m}m total`;
}

// Perforated Double-Feature Screening Ticket modal showing Film 1 + complementary Nightcap.
export default function DoubleFeatureModal({
  pairing,
  loading = false,
  error = null,
  savedIds = new Set(),
  onToggleSave = null,
  onClose,
}) {
  const [copied, setCopied] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const primary = pairing?.primary;
  const companion = pairing?.companion;
  const bothSaved = Boolean(primary && companion && savedIds.has(primary.id) && savedIds.has(companion.id));

  async function handleCopyTicket() {
    if (!primary || !companion) return;
    const total = formatHours(pairing.combinedRuntime);
    const text = [
      'Movie Match — Double Feature Programme',
      `1st Feature: ${primary.title} (${primary.year ?? '—'})${primary.runtime ? ` · ${primary.runtime}m` : ''}`,
      `2nd Feature: ${companion.title} (${companion.year ?? '—'})${companion.runtime ? ` · ${companion.runtime}m` : ''}`,
      total ? `Total runtime: ${total}` : null,
      pairing.pairingReason,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleSaveBoth() {
    if (!onToggleSave || !primary || !companion) return;
    if (!savedIds.has(primary.id)) onToggleSave(primary);
    if (!savedIds.has(companion.id)) onToggleSave(companion);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="double-feature-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate relative w-full max-w-2xl overflow-hidden rounded-3xl"
      >
        {/* Header strip */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              <Sparkles size={12} aria-hidden="true" />
              Double-Feature Screening Ticket
            </p>
            <h2
              id="double-feature-title"
              className="mt-0.5 font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50"
            >
              Tonight&apos;s two-film bill
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close double feature ticket"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-200/80 text-stone-800 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 px-6">
            <Loader2 size={24} className="animate-spin text-tungsten motion-reduce:animate-none" />
            <p className={`text-sm ${mutedText}`}>Curating a complementary second feature…</p>
          </div>
        ) : error || !primary || !companion ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="font-serif text-xl text-stone-900 dark:text-stone-50">
              No companion film found
            </p>
            <p className={`text-sm ${mutedText}`}>
              {error || 'Try relaxing a filter to expand the pairing pool.'}
            </p>
          </div>
        ) : (
          <>
            <div className="px-6 pb-5 pt-2 grid gap-4 sm:grid-cols-2">
              {[
                { label: '01 · Main Feature', film: primary },
                { label: '02 · Late Nightcap', film: companion },
              ].map(({ label, film }) => (
                <div
                  key={film.id}
                  className="flex gap-3.5 rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-3.5 dark:border-[#2A2622] dark:bg-[#141210]"
                >
                  <div className="w-20 shrink-0 aspect-[2/3] overflow-hidden rounded-lg bg-stone-200 dark:bg-stone-800 poster-lift">
                    {film.posterUrl ? (
                      <img
                        src={film.posterUrl}
                        alt={`${film.title} poster`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center p-1 text-center font-serif text-[11px] text-stone-500">
                        {film.title}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                      {label}
                    </p>
                    <h3 className="font-serif text-lg leading-snug text-stone-900 dark:text-stone-50 line-clamp-2">
                      {film.title}
                    </h3>
                    <p className={`text-xs tabular-nums ${mutedText}`}>
                      {film.year ?? '—'}
                      {film.runtime ? ` · ${film.runtime}m` : ''}
                      {film.voteAverage ? ` · ★ ${film.voteAverage.toFixed(1)}` : ''}
                    </p>
                    {film.directors?.[0] && (
                      <p className={`text-[11px] truncate ${mutedText}`}>Dir. {film.directors[0]}</p>
                    )}
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {(film.genres || []).slice(0, 2).map((g) => (
                        <span key={g} className={tagChip}>
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Perforated ticket tear stub */}
            <div className="ticket-tear px-6 py-4 bg-[#FAF6EE]/80 dark:bg-[#151311]/90 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="text-stone-800 dark:text-stone-200 leading-relaxed flex-1">
                  <Film size={13} className="inline mr-1.5 text-tungsten -mt-0.5" aria-hidden="true" />
                  {pairing.pairingReason}
                </p>
                {pairing.combinedRuntime && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-tungsten-soft border border-tungsten px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-tungsten shrink-0">
                    <Clock size={11} aria-hidden="true" />
                    {formatHours(pairing.combinedRuntime)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyTicket}
                  className={`${secondaryButton} px-3.5 py-2 text-xs cursor-pointer`}
                >
                  {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  {copied ? 'Ticket copied' : 'Copy ticket'}
                </button>
                {onToggleSave && (
                  <button
                    type="button"
                    onClick={handleSaveBoth}
                    className={`${tungstenButton} px-4 py-2 text-xs cursor-pointer`}
                  >
                    {bothSaved ? <Check size={13} aria-hidden="true" /> : <Bookmark size={13} aria-hidden="true" />}
                    {bothSaved ? 'Both saved' : 'Save double feature'}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
