import React, { useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';

// Tactile 35mm cinema lobby-card wrapper: GPU-accelerated perspective tilt + warm
// tungsten specular sheen on desktop hover. Disabled on touch and reduced-motion.
export default function LobbyCard3D({
  children,
  className = '',
  maxTilt = 4.5,
  disabled = false,
}) {
  const ref = useRef(null);
  const reduced = useReducedMotion();

  const rawRotX = useMotionValue(0);
  const rawRotY = useMotionValue(0);
  const sheenX = useMotionValue(50);
  const sheenY = useMotionValue(25);
  const sheenOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotX, { stiffness: 260, damping: 24, mass: 0.5 });
  const rotateY = useSpring(rawRotY, { stiffness: 260, damping: 24, mass: 0.5 });
  const smoothSheenOpacity = useSpring(sheenOpacity, { stiffness: 240, damping: 28 });

  const sheenBackground = useMotionTemplate`radial-gradient(280px circle at ${sheenX}% ${sheenY}%, rgba(229, 154, 77, 0.16), transparent 72%)`;

  const handlePointerMove = (e) => {
    if (reduced || disabled || e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawRotY.set((px - 0.5) * 2 * maxTilt);
    rawRotX.set((0.5 - py) * 2 * maxTilt);
    sheenX.set(px * 100);
    sheenY.set(py * 100);
    sheenOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rawRotX.set(0);
    rawRotY.set(0);
    sheenOpacity.set(0);
  };

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 1000,
        transformStyle: 'preserve-3d',
      }}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      <motion.div
        aria-hidden="true"
        style={{
          background: sheenBackground,
          opacity: smoothSheenOpacity,
        }}
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-20"
      />
    </motion.div>
  );
}
