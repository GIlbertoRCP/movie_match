import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Crown, Sparkles, Users } from 'lucide-react';
import { mutedText } from './ui';

function polarPoint(cx, cy, radius, index, total) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
}

function buildPath(points) {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z';
}

const EMPTY = [];

// Overlaid Multi-Player 6-Axis Taste Fingerprint Radar + Group Chemistry + Spotlight Weighting.
export default function GroupChemistryCard({
  chemistry,
  spotlightPlayerId = null,
  isHost = false,
  onToggleSpotlight = null,
}) {
  const reduced = useReducedMotion();
  const players = chemistry?.playerFingerprints ?? EMPTY;
  const consensus = chemistry?.consensusFingerprint ?? EMPTY;

  const dims = 236;
  const cx = dims / 2;
  const cy = dims / 2;
  const maxR = 72;
  const minR = 16;

  const { ringPaths, spokes, labels, playerPaths, consensusPath } = useMemo(() => {
    const refAxes = consensus.length === 6 ? consensus : players[0]?.fingerprint || [];
    const rings = [0.38, 0.68, 1].map((f) =>
      buildPath(Array.from({ length: 6 }, (_, i) => polarPoint(cx, cy, maxR * f, i, 6)))
    );
    const sp = Array.from({ length: 6 }, (_, i) => polarPoint(cx, cy, maxR, i, 6));
    const lbls = refAxes.map((ax, i) => {
      const pt = polarPoint(cx, cy, maxR + 24, i, 6);
      const anchor = Math.abs(pt.x - cx) < 6 ? 'middle' : pt.x > cx ? 'start' : 'end';
      return {
        id: ax.id,
        text: ax.value >= 55 ? ax.posLabel : ax.value <= 45 ? ax.negLabel : ax.label,
        x: pt.x,
        y: pt.y,
        anchor,
      };
    });
    const toPath = (fp) =>
      buildPath(
        fp.map((ax, i) => {
          const r = minR + (Math.max(0, Math.min(100, ax.value ?? 50)) / 100) * (maxR - minR);
          return polarPoint(cx, cy, r, i, 6);
        })
      );
    return {
      ringPaths: rings,
      spokes: sp,
      labels: lbls,
      playerPaths: players.map((p) => ({ ...p, d: toPath(p.fingerprint || []) })),
      consensusPath: consensus.length === 6 ? toPath(consensus) : '',
    };
  }, [players, consensus, cx, cy, maxR, minR]);

  if (players.length === 0) return null;

  return (
    <section
      aria-label="Group taste chemistry"
      className="programme-card film-gate rounded-3xl p-5 sm:p-6 grid gap-6 md:grid-cols-[240px_1fr] items-center"
    >
      {/* Left: Overlaid Multi-Player Radar SVG */}
      <div className="flex justify-center">
        <svg
          width={dims}
          height={dims}
          viewBox={`0 0 ${dims} ${dims}`}
          role="img"
          aria-label="Overlaid multi-player Taste Fingerprints"
          className="overflow-visible"
        >
          {ringPaths.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="currentColor"
              strokeOpacity={i === 2 ? 0.22 : 0.1}
              strokeWidth={1}
              className="text-stone-500 dark:text-stone-400"
            />
          ))}
          {spokes.map((pt, i) => (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={pt.x}
              y2={pt.y}
              stroke="currentColor"
              strokeOpacity={0.1}
              strokeWidth={0.85}
              className="text-stone-500 dark:text-stone-400"
            />
          ))}

          {/* Each player's taste shape */}
          {playerPaths.map((p) => {
            const isSpotlight = spotlightPlayerId === p.playerId;
            return (
              <motion.path
                key={p.playerId}
                animate={{ d: p.d }}
                initial={false}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 200, damping: 24 }}
                fill={p.color}
                fillOpacity={isSpotlight ? 0.24 : 0.11}
                stroke={p.color}
                strokeWidth={isSpotlight ? 2.6 : 1.7}
                strokeLinejoin="round"
              />
            );
          })}

          {/* Group Consensus Centroid (dashed white/ink ring) */}
          {consensusPath && players.length > 1 && (
            <motion.path
              animate={{ d: consensusPath }}
              initial={false}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 200, damping: 24 }}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              className="text-stone-900 dark:text-stone-100"
            />
          )}

          {labels.map((l) => (
            <text
              key={l.id}
              x={l.x}
              y={l.y}
              textAnchor={l.anchor}
              dominantBaseline="central"
              className="fill-stone-700 dark:fill-stone-300 text-[10px] font-medium"
            >
              {l.text}
            </text>
          ))}
        </svg>
      </div>

      {/* Right: Chemistry Insights + Interactive Spotlight Weighting */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              <Users size={12} aria-hidden="true" />
              Group Taste Constellation
            </p>
            <h2 className="mt-0.5 font-serif text-2xl text-stone-900 dark:text-stone-50">
              {players.length > 1
                ? `${chemistry.avgAlignmentPct}% overall taste alignment`
                : 'Your 6-axis Taste Fingerprint'}
            </h2>
          </div>
        </div>

        {/* Chemistry Callouts: Cinema Soulmates & Tonight's Wildcard */}
        {(chemistry.soulmates || chemistry.wildcard) && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {chemistry.soulmates && (
              <div className="rounded-xl border border-[#EAE4D9] bg-[#FBF9F5] p-3 dark:border-[#2A2622] dark:bg-[#141210]">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                  Cinema Soulmates
                </p>
                <p className="mt-0.5 font-serif text-base text-stone-900 dark:text-stone-100">
                  {chemistry.soulmates.names[0]} &amp; {chemistry.soulmates.names[1]}
                </p>
                <p className={`text-xs tabular-nums ${mutedText}`}>
                  {chemistry.soulmates.similarityPct}% taste overlap tonight
                </p>
              </div>
            )}
            {chemistry.wildcard && (
              <div className="rounded-xl border border-[#EAE4D9] bg-[#FBF9F5] p-3 dark:border-[#2A2622] dark:bg-[#141210]">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                  Tonight&apos;s Wildcard
                </p>
                <p className="mt-0.5 font-serif text-base text-stone-900 dark:text-stone-100">
                  {chemistry.wildcard.name}
                </p>
                <p className={`text-xs ${mutedText}`}>
                  {chemistry.wildcard.signatureLean
                    ? `Pulling the room ${chemistry.wildcard.signatureLean.toLowerCase()}`
                    : `${chemistry.wildcard.avgAlignmentPct}% avg overlap`}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Player Legend + Optional Host "Birthday / Spotlight 1.6x" Toggle */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={mutedText}>
              {isHost && onToggleSpotlight && players.length > 1
                ? 'Host Spotlight: click any player to give them 1.6× weight (e.g. birthday pick)'
                : 'Each colour shows one player’s taste polygon; dashed ring = group centroid.'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {players.map((p) => {
              const isSpot = spotlightPlayerId === p.playerId;
              const interactive = Boolean(isHost && onToggleSpotlight && players.length > 1);
              return (
                <button
                  key={p.playerId}
                  type="button"
                  disabled={!interactive}
                  onClick={() => interactive && onToggleSpotlight(p.playerId)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    isSpot
                      ? 'border-tungsten bg-tungsten-soft text-stone-950 dark:text-stone-50'
                      : 'border-[#E5DFD4] bg-[#F6F2EA]/70 text-stone-800 dark:border-[#2B2723] dark:bg-[#141210] dark:text-stone-200'
                  } ${interactive ? 'cursor-pointer hover:border-tungsten' : 'cursor-default'}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span>{p.name}</span>
                  {isSpot && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-tungsten">
                      <Crown size={10} aria-hidden="true" />
                      1.6×
                    </span>
                  )}
                </button>
              );
            })}
            {spotlightPlayerId && isHost && onToggleSpotlight && (
              <button
                type="button"
                onClick={() => onToggleSpotlight(spotlightPlayerId)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
              >
                <Sparkles size={11} /> Clear spotlight
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
