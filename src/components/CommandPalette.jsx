import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  Compass,
  Film,
  Loader2,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { searchCatalog } from '../api/soloApi';
import { cinemaAudio } from '../utils/cinemaFx';
import { mutedText } from './ui';

// Global Cinema Command Palette (Cmd+K / Ctrl+K / "/"):
// Instant fuzzy jump to any of the 3,772 films (to seed a calibration) or any mode/action.
export default function CommandPalette({
  open,
  onClose,
  theme,
  soundEnabled,
  onToggleTheme,
  onToggleSound,
  onOpenSettings = null,
  onSelectAction, // (actionId) => void
  onSeedFilm, // (movie) => void
}) {
  const [query, setQuery] = useState('');
  const [filmResults, setFilmResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (open) {
      setQuery('');
      setFilmResults([]);
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setFilmResults([]);
      setSearching(false);
      return undefined;
    }
    let active = true;
    setSearching(true);
    const id = setTimeout(() => {
      searchCatalog(q, 6)
        .then((res) => {
          if (active) setFilmResults(Array.isArray(res.results) ? res.results : []);
        })
        .catch(() => {
          if (active) setFilmResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 130);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [query, open]);

  const staticCommands = useMemo(
    () => [
      {
        id: 'stage',
        group: 'Navigate',
        label: 'Open 3D IMAX Poster Vault',
        hint: 'Spin real movie posters in 3D, spotlight moods & seed',
        icon: Compass,
        run: () => onSelectAction('stage'),
      },
      {
        id: 'quick',
        group: 'Play',
        label: 'Start Quick Calibration (6 rounds)',
        hint: 'Fast active-learning solo discovery',
        icon: Sparkles,
        run: () => onSelectAction('quick'),
      },
      {
        id: 'deep',
        group: 'Play',
        label: 'Start Deep Dive (10 rounds)',
        hint: 'Sharper taste vector convergence',
        icon: Sparkles,
        run: () => onSelectAction('deep'),
      },
      {
        id: 'bracket',
        group: 'Play',
        label: 'Launch 8-Film Cinema Showdown',
        hint: 'Head-to-head elimination tournament',
        icon: Trophy,
        run: () => onSelectAction('bracket'),
      },
      {
        id: 'multiplayer',
        group: 'Social',
        label: 'Open Watch Party / Multiplayer Room',
        hint: 'Parallel rooms, Showdown, or Async Friday Link',
        icon: Users,
        run: () => onSelectAction('multiplayer'),
      },
      {
        id: 'screening_room',
        group: 'Archive',
        label: 'Open Personal Screening Room',
        hint: 'Saved list, Watch Diary & Past Programmes',
        icon: Bookmark,
        run: () => onSelectAction('screening_room'),
      },
      {
        id: 'toggle_sound',
        group: 'Preferences',
        label: soundEnabled ? 'Mute 35mm Cinema Foley Audio' : 'Enable 35mm Cinema Foley Audio',
        hint: 'Mechanical shutter clicks & reveal chords',
        icon: soundEnabled ? VolumeX : Volume2,
        run: onToggleSound,
      },
      {
        id: 'toggle_theme',
        group: 'Preferences',
        label: theme === 'dark' ? 'Switch to Archival Paper (Light)' : 'Switch to House Lights Down (Dark)',
        hint: 'Toggle colour theme',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      ...(onOpenSettings
        ? [
            {
              id: 'open_settings',
              group: 'Preferences',
              label: 'Open Settings & Language (EN / ES / FR / PT / JA)',
              hint: 'Change interface language, streaming region, theme & data',
              icon: Settings,
              run: onOpenSettings,
            },
          ]
        : []),
    ],
    [soundEnabled, theme, onSelectAction, onToggleSound, onToggleTheme, onOpenSettings]
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedActions = q
      ? staticCommands.filter(
          (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
        )
      : staticCommands;

    const filmItems = filmResults.map((m) => ({
      id: `film-${m.id}`,
      group: 'Seed Calibration from Film',
      label: `${m.title}${m.year ? ` (${m.year})` : ''}`,
      hint: [m.directors?.[0] ? `Dir. ${m.directors[0]}` : null, (m.genres || []).slice(0, 2).join(', ')]
        .filter(Boolean)
        .join(' · '),
      posterUrl: m.posterUrl,
      icon: Film,
      run: () => onSeedFilm(m),
    }));

    return [...filmItems, ...matchedActions];
  }, [query, filmResults, staticCommands, onSeedFilm]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        cinemaAudio.shutterClick(860);
        items[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cinema Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/70 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[#EAE4D9] px-4 py-3.5 dark:border-[#2A2622]">
          <Search size={16} className="text-tungsten shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 3,772 films to seed, or jump to a mode…"
            className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none dark:text-stone-100 dark:placeholder:text-stone-400"
          />
          {searching && <Loader2 size={14} className="animate-spin text-stone-400 motion-reduce:animate-none" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <ul className="max-h-[54vh] overflow-y-auto py-2" role="listbox">
          {items.length === 0 ? (
            <li className={`px-4 py-8 text-center text-xs ${mutedText}`}>
              No matching films or commands.
            </li>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      cinemaAudio.shutterClick(860);
                      item.run();
                      onClose();
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-tungsten-soft text-stone-950 dark:text-stone-50'
                        : 'text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {item.posterUrl ? (
                      <img
                        src={item.posterUrl}
                        alt=""
                        className="h-9 w-6 shrink-0 rounded-xs object-cover"
                      />
                    ) : (
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                          active
                            ? 'bg-tungsten text-stone-50 dark:text-[#141210]'
                            : 'bg-[#EFEAE0] text-stone-600 dark:bg-[#25221E] dark:text-stone-400'
                        }`}
                      >
                        <Icon size={14} aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.label}</p>
                      <p className={`truncate text-xs ${mutedText}`}>{item.hint}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-stone-400">
                      {item.group}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-[#EAE4D9] bg-[#FAF6EE]/80 px-4 py-2 text-[11px] dark:border-[#2A2622] dark:bg-[#141210]/90">
          <span className={mutedText}>↑↓ navigate · Enter select · Esc close</span>
          <span className="font-mono text-tungsten">⌘K</span>
        </div>
      </motion.div>
    </div>
  );
}
