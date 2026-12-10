import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Heart,
  History,
  Loader2,
  Meh,
  Play,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import TopNav from './TopNav';
import TasteFingerprint from './TasteFingerprint';
import { fetchMovieTrailer, fetchMovieWatchLink, searchCatalog } from '../api/soloApi';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { cinemaAudio } from '../utils/cinemaFx';
import {
  mutedText,
  quietButton,
  secondaryButton,
  tagChip,
  tungstenButton,
} from './ui';

function formatShortDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

// Full-page Museum-Grade Personal Cinematheque Archive:
// 01 · Visual Poster Shelf (Saved Queue), 02 · Archival Watch Diary, 03 · Perforated Past Programme Tickets,
// anchored by a live 6-axis Cinema DNA banner & portable JSON backup/restore.
export default function ArchiveHub({
  meta,
  region = 'US',
  soundEnabled = false,
  onToggleSound = null,
  onOpenCmdK = null,
  onOpenSettings = null,
  onNavigateTab, // ('vault' | 'calibrate' | 'friends' | 'archive') => void
  savedMovies = [],
  diary = [],
  seenCount = 0,
  programmes = [],
  useDiaryPrior = true,
  onToggleDiaryPrior,
  onRemoveSaved,
  onRateDiaryEntry,
  onRemoveDiaryEntry,
  onAddDiaryMovie,
  onClearSeen,
  onClearProgrammes,
  onStartSavedList,
  onStartSavedBracket,
  onExportBackup,
  onImportBackup,
  busy = false,
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const reduced = useReducedMotion();

  const [activeSection, setActiveSection] = useState(() =>
    savedMovies.length > 0 ? 'saved' : diary.length > 0 ? 'diary' : 'programmes'
  );
  const [ratingFilter, setRatingFilter] = useState('all'); // 'all' | 'loved' | 'liked' | 'meh'
  const [copiedSaved, setCopiedSaved] = useState(false);
  const [logQuery, setLogQuery] = useState('');
  const [logResults, setLogResults] = useState([]);
  const [importNotice, setImportNotice] = useState(null);
  const [inspectMovie, setInspectMovie] = useState(null);
  const [trailerState, setTrailerState] = useState(null);
  const [watchBusy, setWatchBusy] = useState(false);
  const importRef = useRef(null);

  useEffect(() => {
    if (!inspectMovie) {
      setTrailerState(null);
      return undefined;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setInspectMovie(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectMovie]);

  async function handleLoadTrailer(movieId) {
    setTrailerState({ loading: true, key: null, name: null });
    try {
      const res = await fetchMovieTrailer(movieId);
      setTrailerState({ loading: false, key: res.key || null, name: res.name || 'Trailer' });
    } catch {
      setTrailerState({ loading: false, key: null, name: null });
    }
  }

  async function handleOpenWatch(movie) {
    setWatchBusy(true);
    try {
      const res = await fetchMovieWatchLink(movie.id, region);
      const url = res.link || `https://www.themoviedb.org/movie/${movie.id}/watch`;
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      window.open(`https://www.themoviedb.org/movie/${movie.id}/watch`, '_blank', 'noopener,noreferrer');
    } finally {
      setWatchBusy(false);
    }
  }

  useEffect(() => {
    const q = logQuery.trim();
    if (q.length < 2) {
      setLogResults([]);
      return undefined;
    }
    let active = true;
    const id = setTimeout(() => {
      searchCatalog(q, 6)
        .then((res) => {
          if (active) setLogResults(Array.isArray(res.results) ? res.results : []);
        })
        .catch(() => {
          if (active) setLogResults([]);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [logQuery]);

  async function handleCopySaved() {
    const text = savedMovies
      .map((m) => (m.year ? `${m.title} (${m.year})` : m.title))
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSaved(true);
      setTimeout(() => setCopiedSaved(false), 1800);
    } catch {
      // clipboard unavailable
    }
  }

  function handleImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        onImportBackup?.(data);
        setImportNotice('Backup restored.');
        setTimeout(() => setImportNotice(null), 2500);
      } catch {
        setImportNotice('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  const archiveCount = savedMovies.length + diary.length + programmes.length;
  const lovedCount = diary.filter((d) => d.rating === 'loved').length;

  // Best available 6-axis fingerprint: cloud rolling fingerprint OR most recent programme stamp
  const heroFingerprint = useMemo(() => {
    if (Array.isArray(user?.fingerprint) && user.fingerprint.length === 6) return user.fingerprint;
    const withFp = programmes.find((p) => Array.isArray(p.fingerprint) && p.fingerprint.length === 6);
    return withFp?.fingerprint || null;
  }, [user?.fingerprint, programmes]);

  const filteredDiary = useMemo(() => {
    if (ratingFilter === 'all') return diary;
    return diary.filter((d) => d.rating === ratingFilter);
  }, [diary, ratingFilter]);

  const ratings = [
    { id: 'loved', label: t('archive.loved'), icon: Heart },
    { id: 'liked', label: t('archive.liked'), icon: ThumbsUp },
    { id: 'meh', label: t('archive.meh'), icon: Meh },
  ];

  const sectionTabs = [
    { id: 'saved', code: '01', label: t('archive.tabSaved'), count: savedMovies.length, icon: Bookmark },
    { id: 'diary', code: '02', label: t('archive.tabDiary'), count: diary.length, icon: BookOpen },
    { id: 'programmes', code: '03', label: t('archive.tabProgrammes'), count: programmes.length, icon: History },
  ];

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      <TopNav
        surface="app"
        activeTab="archive"
        catalogCount={meta?.catalogCount || null}
        archiveCount={archiveCount}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenCmdK={onOpenCmdK}
        onOpenSettings={onOpenSettings}
        onSelectTab={(tab) => {
          if (tab !== 'archive') onNavigateTab?.(tab);
        }}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-14 pt-6 sm:px-6 lg:px-8 space-y-7">
        {/* Editorial Archive Masthead + Portable Backup Controls */}
        <section className="flex flex-col gap-4 border-b border-[#E5DFD4] pb-5 lg:flex-row lg:items-end lg:justify-between dark:border-[#25221E]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
              {user
                ? t('archive.syncedEyebrow', { handle: user.handle })
                : t('archive.localEyebrow')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.85rem] leading-[1.06] tracking-[-0.02em] text-stone-900 dark:text-stone-50">
              {t('archive.title')}
            </h1>
            <p className={`text-sm leading-relaxed ${mutedText}`}>
              {importNotice || t('archive.privacyNote')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD8CA] px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-[#B86426] dark:border-[#2B2723] dark:text-stone-200 dark:hover:border-[#E59A4D] transition-colors cursor-pointer"
            >
              <Download size={13} className="text-tungsten" aria-hidden="true" />
              {t('archive.exportJson')}
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD8CA] px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-[#B86426] dark:border-[#2B2723] dark:text-stone-200 dark:hover:border-[#E59A4D] transition-colors cursor-pointer"
            >
              <Upload size={13} className="text-tungsten" aria-hidden="true" />
              {t('archive.importJson')}
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
            />
          </div>
        </section>

        {/* CINEMA DNA & TELEMETRY OVERVIEW CARD */}
        <section className="programme-card film-gate rounded-3xl overflow-hidden">
          <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            {/* Left: 3 Architectural Stat Counters + Taste Prior Switch */}
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3 sm:gap-5">
                <button
                  type="button"
                  onClick={() => setActiveSection('saved')}
                  className="rounded-2xl border border-[#EAE4D9] bg-[#FAF6EE]/70 p-3.5 text-left hover:border-[#B86426] transition-colors cursor-pointer dark:border-[#26231F] dark:bg-[#141210]/70 dark:hover:border-[#E59A4D]"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                    {t('archive.tabSaved')}
                  </p>
                  <p className="mt-1 font-serif text-3xl sm:text-4xl tabular-nums text-stone-900 dark:text-stone-50">
                    {savedMovies.length}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('diary')}
                  className="rounded-2xl border border-[#EAE4D9] bg-[#FAF6EE]/70 p-3.5 text-left hover:border-[#B86426] transition-colors cursor-pointer dark:border-[#26231F] dark:bg-[#141210]/70 dark:hover:border-[#E59A4D]"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                    {t('archive.tabDiary')}
                  </p>
                  <p className="mt-1 font-serif text-3xl sm:text-4xl tabular-nums text-stone-900 dark:text-stone-50">
                    {diary.length}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('programmes')}
                  className="rounded-2xl border border-[#EAE4D9] bg-[#FAF6EE]/70 p-3.5 text-left hover:border-[#B86426] transition-colors cursor-pointer dark:border-[#26231F] dark:bg-[#141210]/70 dark:hover:border-[#E59A4D]"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                    {t('archive.tabProgrammes')}
                  </p>
                  <p className="mt-1 font-serif text-3xl sm:text-4xl tabular-nums text-stone-900 dark:text-stone-50">
                    {programmes.length}
                  </p>
                </button>
              </div>

              {/* Diary Taste-Prior Toggle + Quick Saved Launchers */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#EAE4D9] bg-[#FAF6EE]/60 px-4 py-3 dark:border-[#26231F] dark:bg-[#141210]/60">
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDiaryPrior}
                    onChange={(e) => onToggleDiaryPrior?.(e.target.checked)}
                    className="mt-0.5 accent-[#B86426] dark:accent-[#E59A4D] cursor-pointer"
                  />
                  <span>
                    <strong className="font-medium text-stone-900 dark:text-stone-100">
                      {t('archive.diaryPriorTitle')}
                    </strong>
                    <span className={`block mt-0.5 ${mutedText}`}>
                      {lovedCount > 0
                        ? t('archive.diaryPriorActive', { count: lovedCount })
                        : t('archive.diaryPriorEmpty')}
                    </span>
                  </span>
                </label>

                {seenCount > 0 && onClearSeen && (
                  <button
                    type="button"
                    onClick={onClearSeen}
                    className={`${quietButton} shrink-0 text-xs cursor-pointer`}
                  >
                    {t('archive.resetSeen', { count: seenCount })}
                  </button>
                )}
              </div>
            </div>

            {/* Right: Live 6-Axis Cinema DNA Fingerprint Stamp */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#EAE4D9] bg-[#EFE9DD]/70 p-4 dark:border-[#26231F] dark:bg-[#100E0C]/80">
              <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                {t('results.fingerprintTitle')}
              </p>
              <TasteFingerprint axes={heroFingerprint} variant="full" />
            </div>
          </div>
        </section>

        {/* ARCHITECTURAL UNDERLINE SECTION BAR */}
        <div
          role="tablist"
          aria-label="Archive sections"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD4] dark:border-[#25221E]"
        >
          <div className="flex items-center gap-6">
            {sectionTabs.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    cinemaAudio.shutterClick(820);
                    setActiveSection(item.id);
                  }}
                  className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-stone-950 dark:text-stone-50'
                      : 'text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
                  }`}
                >
                  <span className="font-mono text-[10px] text-tungsten">{item.code}</span>
                  <Icon size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                  <sup className="font-mono text-[10px] opacity-75 tabular-nums">{item.count}</sup>
                  {active && (
                    <motion.span
                      layoutId="archive-section-underline"
                      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B86426] dark:bg-[#E59A4D]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Contextual section actions */}
          {activeSection === 'saved' && savedMovies.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <button
                type="button"
                onClick={handleCopySaved}
                className={`${quietButton} text-xs cursor-pointer`}
              >
                {copiedSaved ? <Check size={13} /> : <Copy size={13} />}
                {copiedSaved ? t('archive.copiedList') : t('archive.copyTitles')}
              </button>
              {savedMovies.length >= 2 && onStartSavedList && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStartSavedList(savedMovies.map((m) => m.id))}
                  className={`${secondaryButton} px-3.5 py-1.5 text-xs cursor-pointer`}
                >
                  <Sparkles size={13} />
                  {t('archive.calibrateSaved', { count: savedMovies.length })}
                </button>
              )}
              {savedMovies.length >= 4 && onStartSavedBracket && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStartSavedBracket(savedMovies.map((m) => m.id))}
                  className={`${tungstenButton} px-3.5 py-1.5 text-xs cursor-pointer`}
                >
                  <Trophy size={13} />
                  {t('archive.showdownBracket')}
                </button>
              )}
            </div>
          )}

          {activeSection === 'programmes' && programmes.length > 0 && onClearProgrammes && (
            <button
              type="button"
              onClick={onClearProgrammes}
              className={`${quietButton} mb-2 text-xs cursor-pointer`}
            >
              {t('archive.clearArchive')}
            </button>
          )}
        </div>

        {/* SECTION CONTENT */}
        <AnimatePresence mode="wait">
          {/* 01 · SAVED QUEUE — VISUAL CINEMA POSTER SHELF */}
          {activeSection === 'saved' && (
            <motion.section
              key="saved"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {savedMovies.length === 0 ? (
                <div className="programme-card rounded-3xl py-16 px-6 text-center space-y-2">
                  <p className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                    {t('archive.emptySavedTitle')}
                  </p>
                  <p className={`text-xs max-w-md mx-auto leading-relaxed ${mutedText}`}>
                    {t('archive.emptySavedBody')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
                  {savedMovies.map((m) => (
                    <article
                      key={m.id}
                      className="group programme-card rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1 motion-reduce:hover:translate-y-0"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-stone-200 dark:bg-stone-800">
                        <button
                          type="button"
                          onClick={() => setInspectMovie(m)}
                          aria-label={`Inspect ${m.title}`}
                          className="block h-full w-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D]"
                        >
                          {m.posterUrl ? (
                            <img
                              src={m.posterUrl}
                              alt={m.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="grid h-full w-full place-items-center p-3 text-center font-serif text-sm text-stone-500">
                              {m.title}
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved?.(m.id)}
                          aria-label={`Remove ${m.title}`}
                          className="absolute right-2 top-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-stone-950/75 text-stone-100 opacity-85 hover:opacity-100 hover:bg-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <div className="p-3 space-y-0.5">
                        <h3 className="truncate font-serif text-base leading-snug text-stone-900 dark:text-stone-50">
                          {m.title}
                        </h3>
                        <p className={`text-[11px] tabular-nums ${mutedText}`}>
                          {m.year ?? '—'}
                          {m.runtime ? ` · ${m.runtime}m` : ''}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </motion.section>
          )}

          {/* 02 · WATCH DIARY — ARCHIVAL FILM LOG + LOGGER */}
          {activeSection === 'diary' && (
            <motion.section
              key="diary"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {/* Search-to-Log Bar + Rating Filter */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {onAddDiaryMovie && (
                  <div className="relative flex-1 max-w-md">
                    <Search
                      size={14}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
                    />
                    <input
                      type="text"
                      value={logQuery}
                      onChange={(e) => setLogQuery(e.target.value)}
                      placeholder={t('archive.logPlaceholder')}
                      aria-label={t('archive.logPlaceholder')}
                      className="w-full rounded-xl border border-[#DFD8CA] bg-[#FAF6EE] pl-9 pr-3 py-2 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#B86426] dark:border-[#2C2824] dark:bg-[#141210] dark:text-stone-100 dark:focus-visible:ring-[#E59A4D]"
                    />
                    {logResults.length > 0 && (
                      <ul className="programme-card absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl py-1 shadow-2xl">
                        {logResults.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onAddDiaryMovie(m, 'loved');
                                setLogQuery('');
                                setLogResults([]);
                              }}
                              className="flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left text-xs hover:bg-[#EFEAE0] dark:hover:bg-[#25221E] cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {m.posterUrl && (
                                  <img
                                    src={m.posterUrl}
                                    alt=""
                                    className="h-8 w-5.5 shrink-0 rounded-xs object-cover"
                                  />
                                )}
                                <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                                  {m.title} {m.year ? `(${m.year})` : ''}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-tungsten shrink-0">
                                <Plus size={12} /> {t('archive.logLoved')}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {diary.length > 0 && (
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#E5DFD4] bg-[#FAF6EE]/70 p-1 dark:border-[#26231F] dark:bg-[#141210]/70">
                    {[
                      { id: 'all', label: t('vault.allFilms') },
                      ...ratings,
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRatingFilter(opt.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          ratingFilter === opt.id
                            ? 'bg-stone-900 text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                            : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {filteredDiary.length === 0 ? (
                <div className="programme-card rounded-3xl py-16 px-6 text-center space-y-2">
                  <p className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                    {t('archive.emptyDiaryTitle')}
                  </p>
                  <p className={`text-xs max-w-md mx-auto leading-relaxed ${mutedText}`}>
                    {t('archive.emptyDiaryBody')}
                  </p>
                </div>
              ) : (
                <div className="grid gap-3.5 md:grid-cols-2">
                  {filteredDiary.map((entry) => (
                    <article
                      key={entry.id}
                      className="programme-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setInspectMovie(entry)}
                        className="flex items-center gap-3.5 min-w-0 text-left cursor-pointer group"
                      >
                        {entry.posterUrl && (
                          <img
                            src={entry.posterUrl}
                            alt=""
                            className="h-16 w-11 shrink-0 rounded-md object-cover bg-stone-200 dark:bg-stone-800 poster-lift transition-transform group-hover:scale-105"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate font-serif text-lg leading-tight text-stone-900 group-hover:text-tungsten dark:text-stone-50 transition-colors">
                            {entry.title}
                          </h3>
                          <p className={`mt-0.5 text-xs tabular-nums ${mutedText}`}>
                            {entry.year ?? '—'}
                            {entry.watchedAt ? ` · ${formatShortDate(entry.watchedAt)}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {ratings.map((r) => {
                          const Icon = r.icon;
                          const active = entry.rating === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onRateDiaryEntry?.(entry.id, r.id)}
                              title={r.label}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-tungsten-soft border border-tungsten text-tungsten'
                                  : 'text-stone-500 hover:bg-stone-200/70 dark:text-stone-400 dark:hover:bg-stone-800'
                              }`}
                            >
                              <Icon size={12} aria-hidden="true" />
                              <span className="hidden xl:inline">{r.label}</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => onRemoveDiaryEntry?.(entry.id)}
                          aria-label={`Remove ${entry.title}`}
                          className={`${quietButton} px-1.5 cursor-pointer`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </motion.section>
          )}

          {/* 03 · PAST PROGRAMMES — PERFORATED SCREENING TICKET LEDGER */}
          {activeSection === 'programmes' && (
            <motion.section
              key="programmes"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {programmes.length === 0 ? (
                <div className="programme-card rounded-3xl py-16 px-6 text-center space-y-2">
                  <p className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                    {t('archive.emptyProgTitle')}
                  </p>
                  <p className={`text-xs max-w-md mx-auto leading-relaxed ${mutedText}`}>
                    {t('archive.emptyProgBody')}
                  </p>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2">
                  {programmes.map((prog) => (
                    <article
                      key={prog.id}
                      className="programme-card film-gate rounded-3xl overflow-hidden flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-[#EAE4D9] bg-[#FAF6EE]/75 px-5 py-3 dark:border-[#26231F] dark:bg-[#141210]/85">
                        <div className="flex items-center gap-2">
                          <span className={tagChip}>
                            {prog.mode === 'bracket'
                              ? t('archive.showdownChampion')
                              : t('archive.roundProgramme', { rounds: prog.rounds || 6 })}
                          </span>
                          <span className={`font-mono text-[10px] ${mutedText}`}>
                            {formatShortDate(prog.date)}
                          </span>
                        </div>
                        {prog.fingerprint?.length === 6 && (
                          <TasteFingerprint axes={prog.fingerprint} variant="mini" />
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-3 p-5">
                        {(prog.picks || []).slice(0, 3).map((pick, i) => (
                          <button
                            key={pick.id}
                            type="button"
                            onClick={() => setInspectMovie(pick)}
                            className="space-y-1.5 text-left group cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] rounded-xl"
                          >
                            <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift">
                              {pick.posterUrl ? (
                                <img
                                  src={pick.posterUrl}
                                  alt={pick.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              ) : (
                                <div className="grid h-full w-full place-items-center p-2 text-center font-serif text-xs text-stone-500">
                                  {pick.title}
                                </div>
                              )}
                              <span className="absolute left-1.5 top-1.5 rounded-md bg-stone-950/80 px-1.5 py-0.5 font-mono text-[9px] text-[#E59A4D]">
                                #{i + 1}
                              </span>
                            </div>
                            <p className="truncate font-serif text-sm text-stone-900 group-hover:text-tungsten dark:text-stone-100 transition-colors">
                              {pick.title}
                            </p>
                            <p className={`font-mono text-[10px] tabular-nums ${mutedText}`}>
                              {pick.year ?? '—'}
                              {pick.matchPct ? ` · ${pick.matchPct}%` : ''}
                            </p>
                          </button>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        {t('desk.tmdbFooter')}
      </footer>

      {/* Interactive Film Trailer & Streaming Inspector Modal */}
      <AnimatePresence>
        {inspectMovie && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-inspect-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-xs"
            onClick={() => setInspectMovie(null)}
          >
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="programme-card film-gate relative w-full max-w-lg overflow-hidden rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setInspectMovie(null)}
                aria-label="Close"
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-500 hover:bg-black/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/5 dark:hover:text-stone-100 cursor-pointer"
              >
                <X size={16} />
              </button>

              <div className="flex gap-4 items-center pr-8">
                {inspectMovie.posterUrl && (
                  <img
                    src={inspectMovie.posterUrl}
                    alt={inspectMovie.title}
                    className="h-28 w-20 shrink-0 rounded-xl object-cover poster-lift"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <h2 id="archive-inspect-title" className="font-serif text-2xl sm:text-3xl leading-tight text-stone-900 dark:text-stone-50">
                    {inspectMovie.title}
                  </h2>
                  <p className={`text-xs tabular-nums ${mutedText}`}>
                    {inspectMovie.year ?? '—'}
                    {inspectMovie.runtime ? ` · ${inspectMovie.runtime}m` : ''}
                    {inspectMovie.matchPct ? ` · ${inspectMovie.matchPct}%` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    trailerState ? setTrailerState(null) : handleLoadTrailer(inspectMovie.id)
                  }
                  className={`${tungstenButton} px-4 py-2 text-xs cursor-pointer`}
                >
                  {trailerState ? <X size={13} /> : <Play size={13} />}
                  {trailerState ? t('results.hideTrailer') : t('results.trailer')}
                </button>
                <button
                  type="button"
                  disabled={watchBusy}
                  onClick={() => handleOpenWatch(inspectMovie)}
                  className={`${secondaryButton} px-4 py-2 text-xs cursor-pointer`}
                >
                  {watchBusy ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
                  {t('bracket.whereToWatch')}
                </button>
              </div>

              {trailerState && (
                <div className="overflow-hidden rounded-xl border border-stone-300 bg-stone-950 dark:border-stone-700">
                  {trailerState.loading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs text-stone-300">
                      <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                      Loading trailer…
                    </div>
                  ) : trailerState.key ? (
                    <div className="aspect-video w-full">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${trailerState.key}?rel=0`}
                        title={`${inspectMovie.title} trailer`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    </div>
                  ) : (
                    <p className="py-6 text-center text-xs text-stone-300">
                      No official YouTube trailer available for this title.
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
