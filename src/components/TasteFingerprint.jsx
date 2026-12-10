import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../context/language';

const DEFAULT_AXES = [
  { id: 'tone', label: 'Atmosphere', negLabel: 'Warm', posLabel: 'Dark', value: 50, lean: 'Balanced' },
  { id: 'pace', label: 'Pacing', negLabel: 'Slow Burn', posLabel: 'High Octane', value: 50, lean: 'Balanced' },
  { id: 'reality', label: 'Reality', negLabel: 'Grounded', posLabel: 'Surreal', value: 50, lean: 'Balanced' },
  { id: 'humor', label: 'Edge', negLabel: 'Serious', posLabel: 'Playful', value: 50, lean: 'Balanced' },
  { id: 'scale', label: 'Scale', negLabel: 'Intimate', posLabel: 'Epic', value: 50, lean: 'Balanced' },
  { id: 'era', label: 'Era', negLabel: 'Classic', posLabel: 'Modern', value: 50, lean: 'Balanced' },
];

function polarPoint(cx, cy, radius, index, total) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
  };
}

function buildPath(points) {
  if (!points.length) return '';
  return (
    points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

// Live animated 6-axis Taste Fingerprint radar SVG.
// Morphs smoothly via Framer Motion springs after every pairwise choice or vector steer.
export default function TasteFingerprint({
  axes = null,
  variant = 'compact', // 'compact' | 'full' | 'mini'
  className = '',
  title = 'Taste Fingerprint',
}) {
  const reduced = useReducedMotion();
  const { t } = useLanguage();
  const trAxis = (raw) => {
    const key = `axes.${raw}`;
    const res = t(key);
    return res !== key ? res : raw;
  };
  const data = Array.isArray(axes) && axes.length === 6 ? axes : DEFAULT_AXES;

  const dims = variant === 'full' ? 216 : variant === 'mini' ? 46 : 64;
  const cx = dims / 2;
  const cy = dims / 2;
  const maxR = variant === 'full' ? 62 : variant === 'mini' ? 18 : 24;
  const minR = maxR * 0.22;

  const { ringPaths, spokes, dataPoints, dataPath, labelCoords } = useMemo(() => {
    const rings = variant === 'mini' ? [0.55, 1] : [0.38, 0.68, 1];
    const rPaths = rings.map((f) =>
      buildPath(data.map((_, i) => polarPoint(cx, cy, maxR * f, i, data.length)))
    );
    const sp = data.map((_, i) => polarPoint(cx, cy, maxR, i, data.length));
    const pts = data.map((axis, i) => {
      const ratio = Math.max(0, Math.min(1, (axis.value ?? 50) / 100));
      const r = minR + ratio * (maxR - minR);
      return polarPoint(cx, cy, r, i, data.length);
    });
    const labels = data.map((axis, i) => {
      const pt = polarPoint(cx, cy, maxR + 22, i, data.length);
      const anchor =
        Math.abs(pt.x - cx) < 6 ? 'middle' : pt.x > cx ? 'start' : 'end';
      return { axis, x: pt.x, y: pt.y, anchor };
    });
    return {
      ringPaths: rPaths,
      spokes: sp,
      dataPoints: pts,
      dataPath: buildPath(pts),
      labelCoords: labels,
    };
  }, [data, cx, cy, maxR, minR, variant]);

  const spring = reduced ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 24 };

  const activeLeans = data.filter((a) => a.lean && a.lean !== 'Balanced');

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        width={dims}
        height={dims}
        viewBox={`0 0 ${dims} ${dims}`}
        role="img"
        aria-label={
          activeLeans.length > 0
            ? `${title}: ${activeLeans.map((a) => a.lean).join(', ')}`
            : `${title}: balanced across 6 cinema axes`
        }
        className="overflow-visible shrink-0"
      >
        <defs>
          <radialGradient id={`tf-fill-${variant}`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="var(--accent-tungsten)" stopOpacity="0.42" />
            <stop offset="100%" stopColor="var(--accent-tungsten)" stopOpacity="0.14" />
          </radialGradient>
        </defs>

        {/* Concentric hexagonal grid rings */}
        {ringPaths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="currentColor"
            strokeOpacity={idx === ringPaths.length - 1 ? 0.2 : 0.1}
            strokeWidth={variant === 'full' ? 1 : 0.85}
            className="text-stone-500 dark:text-stone-400"
          />
        ))}

        {/* Radial spokes */}
        {spokes.map((pt, idx) => (
          <line
            key={idx}
            x1={cx}
            y1={cy}
            x2={pt.x}
            y2={pt.y}
            stroke="currentColor"
            strokeOpacity={0.12}
            strokeWidth={0.8}
            className="text-stone-500 dark:text-stone-400"
          />
        ))}

        {/* Animated Taste Fingerprint polygon */}
        <motion.path
          animate={{ d: dataPath }}
          initial={false}
          transition={spring}
          fill={`url(#tf-fill-${variant})`}
          stroke="var(--accent-tungsten)"
          strokeWidth={variant === 'full' ? 1.8 : 1.4}
          strokeLinejoin="round"
        />

        {/* Vertex dots */}
        {variant !== 'mini' &&
          dataPoints.map((pt, idx) => (
            <motion.circle
              key={data[idx].id}
              animate={{ cx: pt.x, cy: pt.y }}
              initial={false}
              transition={spring}
              r={variant === 'full' ? 3.2 : 1.8}
              fill="var(--accent-tungsten)"
            />
          ))}

        {/* Axis labels (full variant only) */}
        {variant === 'full' &&
          labelCoords.map(({ axis, x, y, anchor }) => (
            <g key={axis.id}>
              <text
                x={x}
                y={y - 2}
                textAnchor={anchor}
                dominantBaseline="central"
                className="fill-stone-800 dark:fill-stone-200 text-[10px] font-medium tracking-wide"
              >
                {axis.value >= 55
                  ? trAxis(axis.posLabel)
                  : axis.value <= 45
                    ? trAxis(axis.negLabel)
                    : trAxis(axis.label)}
              </text>
              <text
                x={x}
                y={y + 10}
                textAnchor={anchor}
                dominantBaseline="central"
                className="fill-stone-500 dark:fill-stone-400 text-[9px] tabular-nums"
              >
                {axis.value}
              </text>
            </g>
          ))}
      </svg>

      {variant === 'full' && activeLeans.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          {activeLeans.slice(0, 4).map((a) => (
            <span
              key={a.id}
              className="rounded-full bg-tungsten-soft border border-tungsten px-2 py-0.5 text-[10px] font-medium text-tungsten"
            >
              {trAxis(a.lean)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
