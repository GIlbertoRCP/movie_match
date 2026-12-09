// Sensory & motion choreography utilities for MovieMatch v2:
// - Pure Web Audio API 35mm cinema foley synth (muted by default, persisted in localStorage)
// - Kinetic scramble-to-lock editorial text decoder hook

import { useEffect, useState } from 'react';

const AUDIO_KEY = 'movie-match:foley';

class CinemaFoleySynth {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    try {
      this.enabled = localStorage.getItem(AUDIO_KEY) === 'true';
    } catch {
      this.enabled = false;
    }
  }

  ensure() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isEnabled() {
    return this.enabled;
  }

  toggle() {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(AUDIO_KEY, String(this.enabled));
    } catch {
      // ignore
    }
    if (this.enabled) {
      this.shutterClick(920);
    }
    return this.enabled;
  }

  // Crisp mechanical 35mm shutter tick on hover, reticle focus, or pairwise vote.
  shutterClick(pitch = 780) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.35, now + 0.028);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  // Soft filtered swoop when the 3D camera transitions between chapters or hotspots.
  cameraSwoop() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1180, now + 0.21);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  // Warm tungsten harmonic chord on "House Lights Down" dive or Champion reveal.
  lightsDown() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [220, 277.18, 329.63, 440]; // warm A major chord
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028 / (idx + 1), now + 0.08 + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.7);
    });
  }
}

export const cinemaAudio = new CinemaFoleySynth();

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·/';

// Kinetic scramble-to-lock text reveal hook (respects reduced-motion).
export function useScrambleText(text, triggerKey, reduced = false) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (reduced || !text) {
      setDisplay(text);
      return undefined;
    }
    let frame = 0;
    const totalFrames = Math.min(22, Math.max(10, text.length + 6));
    let rafId = 0;

    const tick = () => {
      frame += 1;
      const lockedCount = Math.floor((frame / totalFrames) * text.length);
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || i < lockedCount) {
          out += ch;
        } else {
          out += SCRAMBLE_CHARS[(frame * 7 + i * 13) % SCRAMBLE_CHARS.length];
        }
      }
      setDisplay(out);
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, triggerKey, reduced]);

  return display;
}
