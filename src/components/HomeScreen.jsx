import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Compass,
  Loader2,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import TopNav from './TopNav';
import ContextBar from './ContextBar';
import ScreeningRoom from './ScreeningRoom';
import TasteFingerprint from './TasteFingerprint';
import { useGame, roomCodeFromUrl } from '../game/useGame';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { errorMessage } from '../game/errors';
import { cinemaAudio } from '../utils/cinemaFx';
import {
  inputClass,
  primaryButton,
  secondaryButton,
  quietButton,
  tungstenButton,
  mutedText,
} from './ui';

const NAME_MAX = 20;
const CODE_LENGTH = 4;

const normalizeCode = (value) =>
  value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

// Approximate 6-axis pre-flight signal so the live Screening Ticket's Taste Fingerprint SVG
// visibly morphs as you click moods on the Director's Calibration Desk.
const MOOD_PREVIEW_AXES = {
  open: [50, 50, 50, 50, 50, 50],
  cozy: [22, 34, 38, 72, 32, 54],
  tense: [78, 82, 35, 22, 62, 64],
  'mind-bending': [68, 60, 88, 34, 72, 70],
  laugh: [28, 68, 42, 88, 38, 60],
  prestige: [62, 28, 25, 28, 52, 46],
  'late-night': [86, 66, 78, 48, 44, 58],
  international: [56, 38, 54, 42, 48, 52],
};

const AXIS_SPEC = [
  { id: 'tone', label: 'Atmosphere', negLabel: 'Warm', posLabel: 'Dark' },
  { id: 'pace', label: 'Pacing', negLabel: 'Slow Burn', posLabel: 'High Octane' },
  { id: 'reality', label: 'Reality', negLabel: 'Grounded', posLabel: 'Surreal' },
  { id: 'humor', label: 'Edge', negLabel: 'Serious', posLabel: 'Playful' },
  { id: 'scale', label: 'Scale', negLabel: 'Intimate', posLabel: 'Epic' },
  { id: 'era', label: 'Era', negLabel: 'Classic', posLabel: 'Modern' },
];

function buildPreviewAxes(moodId, userFingerprint = null) {
  if (!moodId && Array.isArray(userFingerprint) && userFingerprint.length === 6) {
    return userFingerprint;
  }
  const vals = MOOD_PREVIEW_AXES[moodId || 'open'] || MOOD_PREVIEW_AXES.open;
  return AXIS_SPEC.map((spec, idx) => {
    const value = vals[idx];
    const lean = value >= 60 ? spec.posLabel : value <= 40 ? spec.negLabel : 'Balanced';
    return { ...spec, value, lean };
  });
}

// 35mm perforated contact-sheet preview strip (3 real sample frames from the filtered pool).
function ContactSheetStrip({ films = [], moodKey = 'open', label }) {
  const frames = films.filter((f) => f.posterUrl).slice(0, 3);
  const reduced = useReducedMotion();

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
          {label}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-400 dark:text-stone-500">
          35MM · ISO 400
        </span>
      </div>

      <div className="rounded-xl bg-[#11100E] p-2 ring-1 ring-inset ring-white/10">
        {/* Top sprocket perforations */}
        <div className="mb-1.5 flex justify-between px-1.5" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="h-1 w-2 rounded-[1px] bg-white/15" />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${moodKey}-${frames[0]?.id ?? 'empty'}`}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="grid grid-cols-3 gap-2"
          >
            {(frames.length > 0 ? frames : [null, null, null]).map((film, idx) => (
              <div key={film?.id ?? idx} className="space-y-1">
                <div className="aspect-[2/3] overflow-hidden rounded-[4px] bg-stone-900 ring-1 ring-white/10">
                  {film?.posterUrl ? (
                    <img
                      src={film.posterUrl}
                      alt={film.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-full w-full bg-stone-800/60" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-1 font-mono text-[9px] text-stone-400">
                  <span className="text-[#E59A4D]">0{idx + 1}A</span>
                  <span className="truncate text-stone-400">{film?.year ?? '—'}</span>
                </div>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>

        {/* Bottom sprocket perforations */}
        <div className="mt-1.5 flex justify-between px-1.5" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="h-1 w-2 rounded-[1px] bg-white/15" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomeScreen({
  meta,
  showcaseFilms = [],
  filters,
  onChangeFilters,
  watchlistInfo,
  onWatchlistChange,
  livePoolSize = null,
  region = 'US',
  onChangeRegion = null,
  format = 'quick',
  onChangeFormat = null,
  seedMovie = null,
  onSelectSeedMovie = null,
  initialMultiOpen = false,
  initialRoomDrawerOpen = false,
  initialDrawerTab = null,
  onOpenStage = null,
  onOpenCmdK = null,
  onOpenSettings = null,
  soundEnabled = false,
  onToggleSound = null,
  onStartSolo,
  onStartBracket,
  onCreateAsyncParty = null,
  onStartSavedList,
  onStartSavedBracket,
  onInviteFriendToNewRoom = null,
  onQuickOverlapResults = null,
  soloStarting,
  soloError,
  savedMovies = [],
  onRemoveSaved,
  diary = [],
  useDiaryPrior = true,
  onToggleDiaryPrior,
  onRateDiaryEntry,
  onRemoveDiaryEntry,
  onAddDiaryMovie,
  programmes = [],
  onClearProgrammes,
  onExportBackup,
  onImportBackup,
  seenCount = 0,
  onClearSeen,
}) {
  const { createRoom, joinRoom, notice, savedName, connected } = useGame();
  const { user } = useAuth();
  const { t } = useLanguage();
  const reduced = useReducedMotion();

  const initialCode = roomCodeFromUrl();
  const [multiOpen, setMultiOpen] = useState(Boolean(initialCode) || initialMultiOpen);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(initialRoomDrawerOpen);
  const [drawerTab, setDrawerTab] = useState(initialDrawerTab);
  const [name, setName] = useState(user?.name || savedName);
  const [partyTitle, setPartyTitle] = useState('');
  const [code, setCode] = useState(initialCode);
  const [pending, setPending] = useState(null); // 'create' | 'join' | 'async'
  const [roomError, setRoomError] = useState(null);

  const trimmedName = name.trim();
  const nameValid = trimmedName.length > 0;
  const codeValid = code.length === CODE_LENGTH;
  const statusMsg = soloError ?? roomError ?? notice;
  const minPoolRequired = format === 'bracket' ? 4 : 2;
  const poolTooSmall = typeof livePoolSize === 'number' && livePoolSize < minPoolRequired;
  const archiveCount = savedMovies.length + diary.length + programmes.length;
  const catalogTotal = meta?.catalogCount || 3772;
  const effectivePool = typeof livePoolSize === 'number' ? livePoolSize : catalogTotal;
  const poolPct = Math.max(2, Math.min(100, Math.round((effectivePool / Math.max(1, catalogTotal)) * 100)));

  const previewAxes = useMemo(
    () => buildPreviewAxes(filters.moodPreset, user?.fingerprint ?? null),
    [filters.moodPreset, user?.fingerprint]
  );

  const activeLeans = useMemo(
    () => previewAxes.filter((a) => a.lean && a.lean !== 'Balanced').slice(0, 3),
    [previewAxes]
  );

  const formatCards = [
    {
      id: 'quick',
      code: 'A',
      title: t('desk.quickTitle'),
      meta: t('desk.quickMeta'),
      desc: t('desk.quickDesc'),
      icon: Sparkles,
    },
    {
      id: 'deep',
      code: 'B',
      title: t('desk.deepTitle'),
      meta: t('desk.deepMeta'),
      desc: t('desk.deepDesc'),
      icon: Compass,
    },
    {
      id: 'bracket',
      code: 'C',
      title: t('desk.bracketTitle'),
      meta: t('desk.bracketMeta'),
      desc: t('desk.bracketDesc'),
      icon: Trophy,
    },
  ];

  const activeMoodLabel = filters.moodPreset
    ? t(`moods.${filters.moodPreset}`)
    : t('desk.ticketOpenNight');

  const activeFormatLabel =
    format === 'bracket'
      ? t('desk.bracketTitle')
      : format === 'deep'
        ? `${t('desk.deepTitle')} (10)`
        : `${t('desk.quickTitle')} (${filters.totalRounds || 6})`;

  const launchCtaLabel = soloStarting
    ? format === 'bracket'
      ? t('desk.ticketSeedingBracket')
      : t('desk.ticketStarting')
    : poolTooSmall
      ? t('desk.ticketRelax')
      : format === 'bracket'
        ? t('desk.ticketCtaBracket')
        : format === 'deep'
          ? t('desk.ticketCtaDeep')
          : t('desk.ticketCtaQuick');

  async function runRoomAction(kind, action) {
    setPending(kind);
    setRoomError(null);
    const reply = await action();
    setPending(null);
    if (!reply.ok) setRoomError(reply.error);
  }

  const handleCreate = (event) => {
    event.preventDefault();
    if (!nameValid || pending) return;
    runRoomAction('create', () => createRoom(trimmedName, filters));
  };

  const handleJoin = (event) => {
    event.preventDefault();
    if (!nameValid || !codeValid || pending) return;
    runRoomAction('join', () => joinRoom(code, trimmedName));
  };

  const handleCreateAsync = async (event) => {
    event.preventDefault();
    if (!onCreateAsyncParty || pending) return;
    setPending('async');
    setRoomError(null);
    try {
      await onCreateAsyncParty({
        hostName: trimmedName || 'Host',
        title: partyTitle.trim() || `${trimmedName || 'Friday'}'s Movie Night`,
      });
    } catch (err) {
      setRoomError(err.message || 'bad_request');
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      {/* Unified Architectural Cinema Masthead */}
      <TopNav
        surface="app"
        activeTab={roomDrawerOpen ? 'archive' : multiOpen ? 'party' : 'calibrate'}
        catalogCount={meta?.catalogCount || null}
        archiveCount={archiveCount}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenCmdK={onOpenCmdK}
        onOpenSettings={onOpenSettings}
        onSelectTab={(tab) => {
          if (tab === 'vault') {
            onOpenStage?.();
          } else if (tab === 'calibrate') {
            setMultiOpen(false);
            setRoomDrawerOpen(false);
          } else if (tab === 'party') {
            setRoomDrawerOpen(false);
            setMultiOpen((o) => !o);
          } else if (tab === 'archive') {
            setDrawerTab(null);
            setRoomDrawerOpen(true);
          } else if (tab === 'friends') {
            setDrawerTab('friends');
            setRoomDrawerOpen(true);
          }
        }}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-12 pt-6 sm:px-6 lg:px-8 space-y-6">
        {/* Optional Multiplayer Room Panel */}
        <AnimatePresence>
          {multiOpen && (
            <motion.section
              initial={reduced ? false : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              aria-labelledby="multiplayer-heading"
              className="programme-card rounded-2xl p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${mutedText}`}>
                    Multiplayer Consensus Room
                  </p>
                  <h2
                    id="multiplayer-heading"
                    className="mt-0.5 font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50"
                  >
                    Calibrate together, skip the polarizing picks
                  </h2>
                  <p className={`mt-1 text-sm ${mutedText}`}>
                    Everyone answers {filters.totalRounds || 6} pairs independently on their phone; we merge vectors with Nash Social Welfare.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMultiOpen(false)}
                  className={`${quietButton} cursor-pointer`}
                  aria-label="Close multiplayer options"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid gap-5 md:grid-cols-2 md:items-end">
                <form onSubmit={handleCreate} className="space-y-2.5">
                  <label
                    htmlFor="player-name"
                    className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                  >
                    Your name
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="player-name"
                      type="text"
                      autoComplete="nickname"
                      maxLength={NAME_MAX}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="e.g. Sam"
                      className={inputClass}
                    />
                    <button
                      type="submit"
                      disabled={!nameValid || Boolean(pending)}
                      className={`${primaryButton} shrink-0 cursor-pointer`}
                    >
                      {pending === 'create' ? (
                        <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <Users size={16} aria-hidden="true" />
                      )}
                      {pending === 'create' ? 'Creating…' : 'Create room'}
                    </button>
                  </div>
                </form>

                <form onSubmit={handleJoin} className="space-y-2.5">
                  <label
                    htmlFor="room-code"
                    className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                  >
                    Or join with a 4-letter code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="room-code"
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      value={code}
                      onChange={(event) => setCode(normalizeCode(event.target.value))}
                      placeholder="CODE"
                      className={`${inputClass} min-w-0 text-center font-mono tracking-[0.4em] uppercase`}
                    />
                    <button
                      type="submit"
                      disabled={!nameValid || !codeValid || Boolean(pending)}
                      className={`${secondaryButton} shrink-0 cursor-pointer`}
                    >
                      {pending === 'join' ? 'Joining…' : 'Join'}
                      {pending !== 'join' && <ArrowRight size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </form>
              </div>

              {!connected && (
                <p className={`mt-3 text-xs ${mutedText}`}>Connecting to live room server…</p>
              )}

              {/* Async 48h "Send a Link, Watch Friday" Watch Party Creator */}
              {onCreateAsyncParty && (
                <form
                  onSubmit={handleCreateAsync}
                  className="ticket-tear mt-5 pt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end justify-between"
                >
                  <div className="flex-1 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                      <CalendarClock size={12} aria-hidden="true" />
                      Or send an Async 48h Watch Party Link
                    </p>
                    <p className={`text-xs ${mutedText}`}>
                      Friends calibrate whenever they have 30 seconds before movie time — no live lobby needed.
                    </p>
                    <input
                      type="text"
                      value={partyTitle}
                      maxLength={48}
                      onChange={(e) => setPartyTitle(e.target.value)}
                      placeholder="Optional title (e.g. Friday Night Sci-Fi)"
                      className={`${inputClass} mt-1.5 py-2 text-sm`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={Boolean(pending)}
                    className={`${tungstenButton} shrink-0 py-2.5 px-4 text-xs cursor-pointer`}
                  >
                    {pending === 'async' ? (
                      <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <CalendarClock size={14} aria-hidden="true" />
                    )}
                    Create 48h Async Link
                  </button>
                </form>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        {/* DIRECTOR'S CALIBRATION DESK — Editorial Header Strip */}
        <section className="flex flex-col gap-4 border-b border-[#E5DFD4] pb-5 md:flex-row md:items-end md:justify-between dark:border-[#25221E]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
              {t('desk.kicker')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.85rem] leading-[1.06] tracking-[-0.02em] text-stone-900 dark:text-stone-50">
              {t('desk.title')} <span className="italic text-tungsten">{t('desk.titleAccent')}</span>
            </h1>
            <p className={`text-sm leading-relaxed ${mutedText}`}>{t('desk.subtitle')}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMultiOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DFD8CA] bg-transparent px-3.5 py-2 text-xs font-medium text-stone-700 hover:border-[#B86426] hover:text-stone-950 transition-colors cursor-pointer dark:border-[#2B2723] dark:text-stone-300 dark:hover:border-[#E59A4D] dark:hover:text-stone-50"
            >
              <Users size={14} className="text-tungsten" aria-hidden="true" />
              <span>{t('desk.openWatchParty')}</span>
            </button>
          </div>
        </section>

        {/* ASYMMETRIC 2-COLUMN SPLIT-DESK: Precision Mixing Console (Left) + Sticky Live Screening Ticket (Right) */}
        <div className="grid gap-7 lg:grid-cols-[1.45fr_0.95fr] lg:items-start">
          {/* LEFT COLUMN: Precision Mixing Console */}
          <div className="space-y-6">
            {/* 01 · SESSION FORMAT — Architectural Tactile Cadence Cards */}
            <section aria-labelledby="desk-format-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2
                  id="desk-format-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten"
                >
                  {t('desk.sectionFormat')}
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-400">
                  {activeFormatLabel}
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label={t('desk.sectionFormat')}>
                {formatCards.map((card) => {
                  const Icon = card.icon;
                  const active = format === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        cinemaAudio.shutterClick(active ? 720 : 860);
                        onChangeFormat?.(card.id);
                      }}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${
                        active
                          ? 'border-[#B86426] bg-stone-900 text-stone-50 shadow-md dark:border-[#E59A4D] dark:bg-[#1E1B18] dark:text-stone-50'
                          : 'border-[#E5DFD4] bg-[#FBF9F5]/80 text-stone-900 hover:border-stone-400 dark:border-[#26231F] dark:bg-[#161412]/80 dark:text-stone-100 dark:hover:border-stone-600'
                      }`}
                    >
                      {/* Crisp tungsten active rail along top edge */}
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-[2px] transition-opacity ${
                          active ? 'bg-[#E59A4D] opacity-100' : 'opacity-0'
                        }`}
                      />

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
                            active
                              ? 'bg-[#E59A4D]/15 text-[#E59A4D]'
                              : 'bg-[#EFEAE0] text-stone-700 dark:bg-[#25221E] dark:text-stone-300'
                          }`}
                        >
                          <Icon size={14} aria-hidden="true" />
                        </span>
                        <span
                          className={`font-mono text-[10px] tracking-[0.14em] ${
                            active ? 'text-[#E59A4D]' : 'text-stone-400 dark:text-stone-500'
                          }`}
                        >
                          MODE {card.code}
                        </span>
                      </div>

                      <div className="mt-3.5">
                        <p className="font-serif text-lg leading-tight">{card.title}</p>
                        <p
                          className={`mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                            active ? 'text-[#E59A4D]' : 'text-stone-500 dark:text-stone-400'
                          }`}
                        >
                          {card.meta}
                        </p>
                        <p
                          className={`mt-1.5 text-xs leading-snug ${
                            active ? 'text-stone-300' : mutedText
                          }`}
                        >
                          {card.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 02 · MOOD & SEED ANCHOR + 03 · PLAYABLE POOL & BACKLOG */}
            <section
              aria-label="Mood and pool controls"
              className="programme-card rounded-2xl p-5 sm:p-6"
            >
              <ContextBar
                meta={meta}
                filters={filters}
                onChangeFilters={onChangeFilters}
                watchlistInfo={watchlistInfo}
                onWatchlistChange={onWatchlistChange}
                poolSize={livePoolSize}
                region={region}
                onChangeRegion={onChangeRegion}
                format={format}
                onChangeFormat={onChangeFormat}
                seedMovie={seedMovie}
                onSelectSeedMovie={onSelectSeedMovie}
                deskMode
              />
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Live Perforated Screening Ticket Blueprint */}
          <aside
            aria-label={t('desk.ticketTitle')}
            className="lg:sticky lg:top-20"
          >
            <div className="programme-card film-gate rounded-3xl overflow-hidden shadow-xl">
              {/* Ticket Top Masthead */}
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE4D9] bg-[#FAF6EE]/80 px-5 py-3.5 dark:border-[#2A2622] dark:bg-[#141210]/90">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-tungsten">
                    {t('desk.ticketEyebrow')}
                  </p>
                  <h2 className="font-serif text-xl text-stone-900 dark:text-stone-50 leading-tight">
                    {t('desk.ticketTitle')}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E59A4D] animate-pulse motion-reduce:animate-none" />
                  LIVE
                </span>
              </div>

              {/* Ticket Body */}
              <div className="p-5 space-y-5">
                {/* Hero Live Pool Counter + Bar */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif text-4xl sm:text-[2.75rem] leading-none tabular-nums text-stone-900 dark:text-stone-50">
                      {effectivePool.toLocaleString()}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-tungsten">
                      {poolPct}% OF VAULT
                    </span>
                  </div>
                  <p className={`text-xs ${mutedText}`}>
                    {effectivePool === 0 ? t('desk.ticketZero') : t('desk.ticketPool')}
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE4D9] dark:bg-[#25221E]">
                    <motion.div
                      initial={false}
                      animate={{ width: `${effectivePool === 0 ? 0 : poolPct}%` }}
                      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 28 }}
                      className="h-full rounded-full bg-[#B86426] dark:bg-[#E59A4D]"
                    />
                  </div>
                </div>

                {/* Live Pre-Flight Taste Fingerprint Radar */}
                <div className="flex items-center gap-4 rounded-2xl border border-[#EAE4D9] bg-[#FAF6EE]/70 p-3.5 dark:border-[#26231F] dark:bg-[#141210]/70">
                  <TasteFingerprint
                    axes={previewAxes}
                    variant="compact"
                    title={t('desk.ticketPrior')}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-stone-500 dark:text-stone-400">
                      {t('desk.ticketPrior')}
                    </p>
                    <p className="truncate font-serif text-base text-stone-900 dark:text-stone-100">
                      {activeMoodLabel}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {activeLeans.length > 0 ? (
                        activeLeans.map((a) => (
                          <span
                            key={a.id}
                            className="rounded-sm border border-[#B86426]/35 bg-tungsten-soft px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-tungsten"
                          >
                            {a.lean}
                          </span>
                        ))
                      ) : (
                        <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                          6-axis balanced prior
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 35mm Contact Sheet Preview Strip */}
                <ContactSheetStrip
                  films={showcaseFilms}
                  moodKey={filters.moodPreset || 'open'}
                  label={t('desk.ticketContactSheet')}
                />

                {/* Printed Spec Manifest */}
                <dl className="divide-y divide-[#EAE4D9] text-xs dark:divide-[#25221E]">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className={mutedText}>{t('desk.ticketFormat')}</dt>
                    <dd className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {activeFormatLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className={mutedText}>{t('desk.ticketMood')}</dt>
                    <dd className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {activeMoodLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className={mutedText}>{t('desk.ticketSeed')}</dt>
                    <dd className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {seedMovie ? `${seedMovie.title}${seedMovie.year ? ` (${seedMovie.year})` : ''}` : t('desk.ticketNone')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className={mutedText}>{t('desk.ticketWatchlist')}</dt>
                    <dd className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {filters.watchlistIds?.length > 0
                        ? t('desk.ticketLocked', { count: filters.watchlistIds.length })
                        : t('desk.ticketAllCatalog')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className={mutedText}>{t('desk.ticketRegion')}</dt>
                    <dd className="font-mono text-[11px] text-stone-900 dark:text-stone-100">
                      {region}
                      {filters.providers?.length > 0 ? ` · ${filters.providers.length} streaming` : ''}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Perforated Tear-Off Stub Launch Action */}
              <div className="ticket-tear bg-[#FAF6EE]/80 px-5 py-4 space-y-2.5 dark:bg-[#141210]/90">
                <button
                  type="button"
                  disabled={soloStarting || poolTooSmall}
                  onClick={format === 'bracket' ? onStartBracket : onStartSolo}
                  className={`${
                    format === 'bracket' ? tungstenButton : primaryButton
                  } w-full py-3 text-sm cursor-pointer`}
                >
                  {soloStarting ? (
                    <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : format === 'bracket' ? (
                    <Trophy size={16} aria-hidden="true" />
                  ) : (
                    <Sparkles size={16} aria-hidden="true" />
                  )}
                  <span>{launchCtaLabel}</span>
                  {!soloStarting && !poolTooSmall && <ArrowRight size={15} aria-hidden="true" />}
                </button>

                {statusMsg && (
                  <p role="status" className="text-center text-xs text-stone-700 dark:text-stone-300">
                    {errorMessage(statusMsg)}
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>

      <AnimatePresence>
        {roomDrawerOpen && (
          <ScreeningRoom
            initialTab={drawerTab}
            savedMovies={savedMovies}
            diary={diary}
            seenCount={seenCount}
            programmes={programmes}
            useDiaryPrior={useDiaryPrior}
            onToggleDiaryPrior={onToggleDiaryPrior}
            onRemoveSaved={onRemoveSaved}
            onRateDiaryEntry={onRateDiaryEntry}
            onRemoveDiaryEntry={onRemoveDiaryEntry}
            onAddDiaryMovie={onAddDiaryMovie}
            onClearSeen={onClearSeen}
            onClearProgrammes={onClearProgrammes}
            onStartSavedList={onStartSavedList}
            onStartSavedBracket={onStartSavedBracket}
            onInviteFriendToNewRoom={onInviteFriendToNewRoom}
            onQuickOverlapResults={onQuickOverlapResults}
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
            busy={soloStarting}
            onClose={() => setRoomDrawerOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
