import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Loader2,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import TopNav from './TopNav';
import ContextBar from './ContextBar';
import FormatStage3D from './FormatStage3D';
import ScreeningRoom from './ScreeningRoom';
import TasteFingerprint from './TasteFingerprint';
import { useGame } from '../game/useGame';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { errorMessage } from '../game/errors';
import {
  primaryButton,
  tungstenButton,
  mutedText,
} from './ui';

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
  initialRoomDrawerOpen = false,
  initialDrawerTab = null,
  onOpenStage = null,
  onOpenFriends = null,
  onOpenCmdK = null,
  onOpenSettings = null,
  soundEnabled = false,
  onToggleSound = null,
  onStartSolo,
  onStartBracket,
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
  const { notice } = useGame();
  const { user } = useAuth();
  const { t } = useLanguage();
  const reduced = useReducedMotion();

  const [roomDrawerOpen, setRoomDrawerOpen] = useState(initialRoomDrawerOpen);
  const [drawerTab, setDrawerTab] = useState(initialDrawerTab);

  const statusMsg = soloError ?? notice;
  const minPoolRequired = format === 'bracket' ? 4 : 2;
  const poolTooSmall = typeof livePoolSize === 'number' && livePoolSize < minPoolRequired;
  const archiveCount = savedMovies.length + diary.length + programmes.length;
  const catalogTotal = meta?.catalogCount || 3772;
  const effectivePool = typeof livePoolSize === 'number' ? livePoolSize : catalogTotal;
  const poolPct = Math.max(2, Math.min(100, Math.round((effectivePool / Math.max(1, catalogTotal)) * 100)));

  const trAxis = (raw) => {
    const key = `axes.${raw}`;
    const res = t(key);
    return res !== key ? res : raw;
  };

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

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      {/* Unified Architectural Cinema Masthead */}
      <TopNav
        surface="app"
        activeTab={roomDrawerOpen ? 'archive' : 'calibrate'}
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
            setRoomDrawerOpen(false);
          } else if (tab === 'friends' || tab === 'party') {
            onOpenFriends?.();
          } else if (tab === 'archive') {
            setDrawerTab(null);
            setRoomDrawerOpen(true);
          }
        }}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-12 pt-6 sm:px-6 lg:px-8 space-y-6">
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

          {onOpenFriends && (
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenFriends}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DFD8CA] bg-transparent px-3.5 py-2 text-xs font-medium text-stone-700 hover:border-[#B86426] hover:text-stone-950 transition-colors cursor-pointer dark:border-[#2B2723] dark:text-stone-300 dark:hover:border-[#E59A4D] dark:hover:text-stone-50"
              >
                <Users size={14} className="text-tungsten" aria-hidden="true" />
                <span>{t('desk.openFriends')}</span>
              </button>
            </div>
          )}
        </section>

        {/* ASYMMETRIC 2-COLUMN SPLIT-DESK: Precision Mixing Console (Left) + Sticky Live Screening Ticket (Right) */}
        <div className="grid gap-7 lg:grid-cols-[1.45fr_0.95fr] lg:items-start">
          {/* LEFT COLUMN: Precision Hardware Console (3D Format Stage + Rotating Mood Aperture + Playable Pool) */}
          <div className="space-y-6">
            {/* 01 · SESSION FORMAT — 3D Perspective Monolith Projector Bay */}
            <FormatStage3D
              formats={formatCards}
              selectedFormat={format}
              onSelectFormat={onChangeFormat}
              showcaseFilms={showcaseFilms}
              sectionLabel={t('desk.sectionFormat')}
            />

            {/* 02 · ROTATING MOOD APERTURE WHEEL + 03 · PLAYABLE POOL & BACKLOG */}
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
              showcaseFilms={showcaseFilms}
              deskMode
            />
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
                  {t('desk.liveBadge')}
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
                      {t('desk.ofVault', { pct: poolPct })}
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
                            {trAxis(a.lean)}
                          </span>
                        ))
                      ) : (
                        <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                          {t('desk.balancedPrior')}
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
                      {filters.providers?.length > 0
                        ? ` · ${t('desk.streamingCount', { count: filters.providers.length })}`
                        : ''}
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
        {t('desk.tmdbFooter')}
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
