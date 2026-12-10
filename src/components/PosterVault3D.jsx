import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cinemaAudio } from '../utils/cinemaFx';

function normalizeAngleDelta(target, current) {
  let diff = ((target - current) % 360 + 540) % 360 - 180;
  return diff;
}

// GPU-accelerated 2-tier Curved 3D IMAX Poster Vault.
// Renders up to 32 real TMDB posters around a staggered 3D cylinder with
// pointer/touch drag inertia, wheel spin, vertical parallax pitch, mood spotlighting,
// and automatic rotation to glide a selected mood's flagship film to front-center.
export default function PosterVault3D({
  films = [],
  activeMood = null,
  selectedFilm = null,
  diving = false,
  reducedMotion = false,
  onHoverFilm = null,
  onSelectFilm = null,
}) {
  const stageRef = useRef(null);
  const containerRef = useRef(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [draggingUI, setDraggingUI] = useState(false);

  // Responsive cylinder radius & poster dimensions
  const [dims, setDims] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    if (w < 640) return { radius: 370, cardW: 108, cardH: 162, rowGap: 92 };
    if (w < 1024) return { radius: 520, cardW: 136, cardH: 204, rowGap: 114 };
    return { radius: 660, cardW: 158, cardH: 237, rowGap: 132 };
  });

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      if (w < 640) setDims({ radius: 370, cardW: 108, cardH: 162, rowGap: 92 });
      else if (w < 1024) setDims({ radius: 520, cardW: 136, cardH: 204, rowGap: 114 });
      else setDims({ radius: 660, cardW: 158, cardH: 237, rowGap: 132 });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Lay out films across 2 staggered horizontal rings (up to 16 per row)
  const layout = useMemo(() => {
    const slice = films.slice(0, 32);
    const cols = Math.max(8, Math.ceil(slice.length / 2));
    const step = 360 / cols;
    return slice.map((film, idx) => {
      const row = idx % 2; // 0 = top tier, 1 = bottom tier
      const col = Math.floor(idx / 2);
      const angle = col * step + (row === 1 ? step * 0.5 : 0);
      return { film, row, col, angle };
    });
  }, [films]);

  // Physics refs (updated inside rAF with zero React re-renders)
  const physRef = useRef({
    angleY: 0,
    velY: 0,
    targetAngleY: null,
    tiltX: 0,
    targetTiltX: 0,
    isDragging: false,
    dragMoved: false,
    lastX: 0,
    paused: false,
  });

  // Pause auto-drift while hovering or inspecting a selected poster
  useEffect(() => {
    physRef.current.paused = Boolean(hoveredId || selectedFilm);
  }, [hoveredId, selectedFilm]);

  // When a mood filter is hovered/selected, smoothly glide the closest matching flagship poster to front-center!
  useEffect(() => {
    if (!activeMood || layout.length === 0) {
      physRef.current.targetAngleY = null;
      return;
    }
    const cur = physRef.current.angleY;
    let bestDelta = Infinity;
    let bestTarget = null;
    for (const item of layout) {
      if (item.film.primaryMood === activeMood || item.film.moodIds?.includes(activeMood)) {
        const desiredAngleY = -item.angle;
        const delta = normalizeAngleDelta(desiredAngleY, cur);
        if (Math.abs(delta) < Math.abs(bestDelta)) {
          bestDelta = delta;
          bestTarget = cur + delta;
        }
      }
    }
    if (bestTarget != null) {
      physRef.current.velY = 0;
      physRef.current.targetAngleY = bestTarget;
    }
  }, [activeMood, layout]);

  // Main 60/120fps physics + GPU transform loop
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const p = physRef.current;

      if (!p.isDragging) {
        if (p.targetAngleY != null) {
          const diff = p.targetAngleY - p.angleY;
          p.angleY += diff * 0.085;
          if (Math.abs(diff) < 0.08) {
            p.angleY = p.targetAngleY;
            p.targetAngleY = null;
          }
        } else {
          p.angleY += p.velY;
          p.velY *= 0.94;
          if (Math.abs(p.velY) < 0.004) p.velY = 0;
          if (!reducedMotion && !p.paused && Math.abs(p.velY) < 0.04) {
            p.angleY -= 0.075; // gentle cinematic cinema-reel orbit
          }
        }
      }

      p.tiltX += (p.targetTiltX - p.tiltX) * 0.08;

      if (stageRef.current) {
        const zoomZ = diving ? 260 : selectedFilm ? -90 : 0;
        const scale = diving ? 1.16 : 1;
        stageRef.current.style.transform = `translate3d(0, 0, ${-dims.radius + zoomZ}px) scale(${scale}) rotateX(${p.tiltX.toFixed(2)}deg) rotateY(${p.angleY.toFixed(3)}deg)`;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [dims.radius, diving, selectedFilm, reducedMotion]);

  // Wheel spin + vertical parallax pitch
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const onWheel = (e) => {
      if (selectedFilm) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      physRef.current.targetAngleY = null;
      physRef.current.velY -= delta * 0.012;
      physRef.current.velY = Math.max(-4.5, Math.min(4.5, physRef.current.velY));
    };

    const onPointerMoveWindow = (e) => {
      if (reducedMotion) return;
      const normY = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      physRef.current.targetTiltX = -normY * 9;
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMoveWindow, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMoveWindow);
    };
  }, [selectedFilm, reducedMotion]);

  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    physRef.current.isDragging = true;
    physRef.current.dragMoved = false;
    physRef.current.lastX = e.clientX;
    physRef.current.targetAngleY = null;
    physRef.current.velY = 0;
    setDraggingUI(true);
  };

  const handlePointerMove = (e) => {
    const p = physRef.current;
    if (!p.isDragging) return;
    const dx = e.clientX - p.lastX;
    if (Math.abs(dx) > 3) p.dragMoved = true;
    p.lastX = e.clientX;
    const degDelta = dx * 0.19;
    p.angleY += degDelta;
    p.velY = degDelta * 0.65;
  };

  const handlePointerUp = () => {
    if (!physRef.current.isDragging) return;
    physRef.current.isDragging = false;
    setDraggingUI(false);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative h-full w-full overflow-hidden select-none touch-pan-y ${
        draggingUI ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{ perspective: '1320px' }}
    >
      {/* Clean projector loading indicator while backend catalog wakes up */}
      {layout.length === 0 && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 pointer-events-none">
          <span className="h-9 w-9 rounded-full border-2 border-[#B86426]/25 border-t-[#B86426] dark:border-[#E59A4D]/25 dark:border-t-[#E59A4D] animate-spin motion-reduce:animate-none" />
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
            Loading 3D Poster Vault…
          </p>
        </div>
      )}

      {/* 3D Curved Cylinder Stage */}
      <div
        ref={stageRef}
        className="absolute left-1/2 top-1/2 will-change-transform transition-opacity duration-150"
        style={{
          transformStyle: 'preserve-3d',
          opacity: diving ? 0 : 1,
        }}
      >
        {layout.map(({ film, row, angle }) => {
          const isMatch =
            !activeMood ||
            film.primaryMood === activeMood ||
            film.moodIds?.includes(activeMood);
          const isHovered = hoveredId === film.id;
          const isSelected = selectedFilm?.id === film.id;
          const yOffset = row === 0 ? -dims.rowGap : dims.rowGap;
          const zLift = isSelected ? 46 : isHovered ? 30 : activeMood && isMatch ? 18 : 0;

          return (
            <button
              key={film.id}
              type="button"
              onMouseEnter={() => {
                setHoveredId(film.id);
                onHoverFilm?.(film);
                cinemaAudio.shutterClick(820);
              }}
              onMouseLeave={() => {
                setHoveredId((prev) => (prev === film.id ? null : prev));
                onHoverFilm?.(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (physRef.current.dragMoved) return;
                cinemaAudio.shutterClick(980);
                onSelectFilm?.(film);
              }}
              aria-label={`Inspect ${film.title}${film.year ? ` (${film.year})` : ''}`}
              className="group absolute left-0 top-0 rounded-2xl overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D] cursor-pointer"
              style={{
                width: `${dims.cardW}px`,
                height: `${dims.cardH}px`,
                marginLeft: `${-dims.cardW / 2}px`,
                marginTop: `${-dims.cardH / 2}px`,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: `rotateY(${angle}deg) translate3d(0, ${yOffset}px, ${dims.radius + zLift}px)`,
                transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease, filter 320ms ease, box-shadow 320ms ease',
                opacity: isMatch ? 1 : 0.32,
                filter: isMatch
                  ? isHovered || isSelected
                    ? 'brightness(1.06) contrast(1.04)'
                    : 'brightness(0.92)'
                  : 'grayscale(95%) brightness(0.45)',
                boxShadow:
                  isHovered || isSelected
                    ? '0 24px 48px -12px rgba(0,0,0,0.85), 0 0 0 1.5px rgba(229,154,77,0.85), 0 0 28px rgba(229,154,77,0.28)'
                    : activeMood && isMatch
                      ? '0 20px 42px -14px rgba(0,0,0,0.85), 0 0 0 1px rgba(229,154,77,0.45)'
                      : '0 20px 42px -16px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.08)',
              }}
            >
              {film.posterUrl ? (
                <img
                  src={film.posterUrl}
                  alt={`${film.title} poster`}
                  draggable={false}
                  loading="eager"
                  className="h-full w-full object-cover pointer-events-none"
                />
              ) : (
                <div className="grid h-full w-full place-items-center bg-[#1A1816] p-3 text-center font-serif text-sm text-stone-300">
                  {film.title}
                </div>
              )}

              {/* Warm tungsten top specular glint on hover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background:
                    'linear-gradient(155deg, rgba(229,154,77,0.24) 0%, transparent 45%)',
                }}
              />
            </button>
          );
        })}
      </div>

      {/* Left & Right Theme-Adaptive Edge Vignette so posters emerge smoothly from the room */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 dark:hidden"
        style={{
          background:
            'radial-gradient(ellipse 68% 66% at 50% 50%, transparent 45%, rgba(246,242,234,0.82) 100%), linear-gradient(90deg, rgba(246,242,234,0.94) 0%, transparent 18%, transparent 82%, rgba(246,242,234,0.94) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 hidden dark:block"
        style={{
          background:
            'radial-gradient(ellipse 68% 66% at 50% 50%, transparent 42%, rgba(11,10,9,0.86) 100%), linear-gradient(90deg, rgba(11,10,9,0.92) 0%, transparent 18%, transparent 82%, rgba(11,10,9,0.92) 100%)',
        }}
      />
    </div>
  );
}
