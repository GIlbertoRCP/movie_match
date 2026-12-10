import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  X,
  Check,
  Loader2,
  Tv,
  Clock,
  ListChecks,
  Search,
  Sparkles,
  Trophy,
  Compass,
} from 'lucide-react';
import { parseWatchlist, searchCatalog, SUPPORTED_REGIONS } from '../api/soloApi';
import { useLanguage } from '../context/language';
import MoodSelector from './MoodSelector';
import { inputClass, secondaryButton, quietButton, tungstenChip, mutedText } from './ui';

const RUNTIME_OPTIONS = [
  { label: 'Any length', value: null },
  { label: '≤ 100m', value: 100 },
  { label: '≤ 120m', value: 120 },
  { label: '≤ 150m', value: 150 },
];

const ROUND_OPTIONS = [5, 6, 7, 10];

const FORMAT_OPTIONS = [
  { id: 'quick', label: 'Quick', hint: '6 rounds', icon: Sparkles },
  { id: 'deep', label: 'Deep Dive', hint: '10 rounds', icon: Compass },
  { id: 'bracket', label: 'Showdown', hint: '8-film bracket', icon: Trophy },
];

const DISCOVERY_OPTIONS = [
  { value: 'popular', label: 'Crowd-pleasers' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'deep_cuts', label: 'Deep cuts' },
];

const SAMPLE_WATCHLIST = [
  'Parasite (2019)',
  'Arrival (2016)',
  'Spirited Away (2001)',
  'In the Mood for Love (2000)',
  'The Grand Budapest Hotel (2014)',
  'Whiplash (2014)',
  'No Country for Old Men (2007)',
  'Knives Out (2019)',
  'Past Lives (2023)',
  'The Holdovers (2023)',
  'Zodiac (2007)',
  'Everything Everywhere All at Once (2022)',
].join('\n');

// Borderless warm-stone fill that flips cleanly to solid ink when selected.
function chipClass(active) {
  return `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
    active
      ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
      : 'bg-[#EFEAE0]/90 text-stone-700 hover:bg-[#E5DEC9] hover:text-stone-900 dark:bg-[#25221E] dark:text-stone-300 dark:hover:bg-[#312D27] dark:hover:text-stone-100'
  }`;
}

export default function ContextBar({
  meta,
  filters,
  onChangeFilters,
  watchlistInfo,
  onWatchlistChange,
  poolSize = null,
  region = 'US',
  onChangeRegion = null,
  format = 'quick',
  onChangeFormat = null,
  seedMovie = null,
  onSelectSeedMovie = null,
  compact = false,
  deskMode = false, // Director's Calibration Desk mode: numbered sections, format & CTA owned by Desk/Ticket
  primaryAction = null, // optional right-aligned CTA rendered inside the unified bottom dock
}) {
  const { t } = useLanguage();
  const [openTab, setOpenTab] = useState(null); // null | 'streaming' | 'pace' | 'watchlist'
  const [watchlistText, setWatchlistText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [seedQuery, setSeedQuery] = useState('');
  const [seedResults, setSeedResults] = useState([]);
  const [seedSearching, setSeedSearching] = useState(false);
  const [seedFocused, setSeedFocused] = useState(false);
  const fileRef = useRef(null);

  // Debounced instant catalog search (<2ms server-side) for "Start from a film you love".
  useEffect(() => {
    const q = seedQuery.trim();
    if (!q || q.length < 2) {
      setSeedResults([]);
      setSeedSearching(false);
      return undefined;
    }
    let active = true;
    setSeedSearching(true);
    const id = setTimeout(() => {
      searchCatalog(q, 5)
        .then((res) => {
          if (active) setSeedResults(Array.isArray(res.results) ? res.results : []);
        })
        .catch(() => {
          if (active) setSeedResults([]);
        })
        .finally(() => {
          if (active) setSeedSearching(false);
        });
    }, 160);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [seedQuery]);

  const providers = meta?.providers ?? [];
  const decades = meta?.decades ?? ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];
  const moodPresets = meta?.moodPresets ?? [];
  const localMedia = meta?.localMedia ?? { enabled: false, provider: null };

  const streamingCount =
    (filters.providers?.length || 0) +
    (filters.includeFree ? 1 : 0) +
    (filters.includeRent ? 1 : 0) +
    (filters.localMode && filters.localMode !== 'off' ? 1 : 0);
  const paceCount =
    (filters.maxRuntime ? 1 : 0) +
    (filters.decades?.length || 0) +
    (filters.discovery && filters.discovery !== 'balanced' ? 1 : 0);
  const watchlistCount = filters.watchlistIds?.length || 0;
  const hasAnyFilter =
    streamingCount > 0 ||
    paceCount > 0 ||
    watchlistCount > 0 ||
    Boolean(filters.moodPreset) ||
    Boolean(seedMovie);

  const toggleTab = (tabId) => setOpenTab((prev) => (prev === tabId ? null : tabId));

  const toggleProvider = (id) => {
    const current = filters.providers || [];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    onChangeFilters({ ...filters, providers: next });
  };

  const toggleDecade = (dec) => {
    const current = filters.decades || [];
    const next = current.includes(dec) ? current.filter((x) => x !== dec) : [...current, dec];
    onChangeFilters({ ...filters, decades: next });
  };

  const setMood = (moodId) => {
    onChangeFilters({
      ...filters,
      moodPreset: moodId,
    });
  };

  async function handleParseText(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return;
    setParsing(true);
    setParseError(null);
    try {
      const result = await parseWatchlist(trimmed);
      if (result.matchedIds.length === 0) {
        setParseError(`No titles matched our catalog (${result.total} checked). Try checking spelling.`);
      } else {
        onWatchlistChange(result);
        onChangeFilters({ ...filters, watchlistIds: result.matchedIds });
      }
    } catch (err) {
      setParseError(err.message || 'Could not parse watchlist.');
    } finally {
      setParsing(false);
    }
  }

  function handleFileUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setWatchlistText(content.slice(0, 60_000));
      handleParseText(content);
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function clearWatchlist() {
    setWatchlistText('');
    setParseError(null);
    onWatchlistChange(null);
    onChangeFilters({ ...filters, watchlistIds: [] });
  }

  function handleFileDrop(event) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setWatchlistText(content.slice(0, 60_000));
      handleParseText(content);
    };
    reader.readAsText(file);
  }

  function resetAllFilters() {
    clearWatchlist();
    onSelectSeedMovie?.(null);
    setSeedQuery('');
    setSeedResults([]);
    onChangeFilters({
      providers: [],
      includeFree: false,
      includeRent: false,
      maxRuntime: null,
      decades: [],
      watchlistIds: [],
      moodPreset: null,
      localMode: 'off',
      discovery: 'balanced',
      totalRounds: format === 'deep' ? 10 : 6,
    });
  }

  const filterTabs = [
    { id: 'streaming', label: 'Streaming', icon: Tv, count: streamingCount },
    { id: 'pace', label: 'Runtime & Era', icon: Clock, count: paceCount },
    { id: 'watchlist', label: 'Watchlist', icon: ListChecks, count: watchlistCount },
  ];

  return (
    <div className={deskMode ? 'space-y-6' : 'space-y-4'}>
      {/* Band 1: Bespoke Animated Cinema Mood Vignette Grid */}
      <div className="space-y-3">
        {deskMode && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              {t('desk.sectionMood')}
            </h2>
            {onSelectSeedMovie && format !== 'bracket' && (
              <div className="relative w-full sm:w-64">
                {seedMovie ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-tungsten bg-tungsten-soft px-2.5 py-1 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {seedMovie.posterUrl && (
                        <img
                          src={seedMovie.posterUrl}
                          alt=""
                          className="h-5 w-3.5 shrink-0 rounded-xs object-cover"
                        />
                      )}
                      <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                        {seedMovie.title}
                        {seedMovie.year ? ` (${seedMovie.year})` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSeedMovie(null);
                        setSeedQuery('');
                        setSeedResults([]);
                      }}
                      aria-label="Clear seed film"
                      className="shrink-0 rounded-full p-0.5 text-tungsten hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search
                      size={13}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-500"
                    />
                    <input
                      type="text"
                      value={seedQuery}
                      onChange={(e) => setSeedQuery(e.target.value)}
                      onFocus={() => setSeedFocused(true)}
                      onBlur={() => setTimeout(() => setSeedFocused(false), 160)}
                      placeholder="Start from a film you love…"
                      aria-label="Start from a film you love"
                      className="w-full rounded-lg border border-[#DFD8CA] bg-[#FBF9F5] pl-8 pr-7 py-1.5 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#B86426] dark:border-[#2C2824] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-400 dark:focus-visible:ring-[#E59A4D]"
                    />
                    {seedSearching && (
                      <Loader2
                        size={12}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-stone-400 motion-reduce:animate-none"
                      />
                    )}
                    {seedFocused && seedResults.length > 0 && (
                      <ul
                        role="listbox"
                        aria-label="Matching films"
                        className="programme-card absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl py-1 shadow-xl"
                      >
                        {seedResults.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                onSelectSeedMovie(m);
                                setSeedQuery('');
                                setSeedResults([]);
                                setSeedFocused(false);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-[#EFEAE0] dark:hover:bg-[#25221E] cursor-pointer"
                            >
                              {m.posterUrl ? (
                                <img
                                  src={m.posterUrl}
                                  alt=""
                                  className="h-8 w-5.5 shrink-0 rounded-xs object-cover bg-stone-200 dark:bg-stone-800"
                                />
                              ) : (
                                <span className="h-8 w-5.5 shrink-0 rounded-xs bg-stone-200 dark:bg-stone-800" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                                  {m.title}
                                </p>
                                <p className={`truncate text-[11px] ${mutedText}`}>
                                  {m.year ?? '—'}
                                  {m.directors?.[0] ? ` · ${m.directors[0]}` : ''}
                                </p>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <MoodSelector
          moodPresets={moodPresets}
          selectedMood={filters.moodPreset ?? null}
          onSelectMood={setMood}
          compact={compact}
          hideHeader={deskMode}
        />
      </div>

      {/* Band 1.5: Discovery Format + Optional "Start from a film you love" Seed Search (standard non-desk mode) */}
      {!compact && !deskMode && (onChangeFormat || onSelectSeedMovie) && (
        <div className="flex flex-col gap-3 border-t border-[#EAE4D9] pt-4 md:flex-row md:items-center md:justify-between dark:border-[#2A2622]">
          {onChangeFormat && (
            <div
              role="radiogroup"
              aria-label="Discovery format"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#EFEAE0]/90 p-1 dark:bg-[#141210] border border-[#E5DFD4] dark:border-[#2B2723]"
            >
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeFormat(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-stone-900 text-stone-50 shadow-xs dark:bg-[#E59A4D] dark:text-[#141210]'
                        : 'text-stone-700 hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-100'
                    }`}
                  >
                    <Icon size={13} aria-hidden="true" />
                    <span>{opt.label}</span>
                    <span className={`hidden sm:inline text-[10px] ${active ? 'opacity-80' : 'opacity-65'}`}>
                      · {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {onSelectSeedMovie && format !== 'bracket' && (
            <div className="relative flex-1 md:max-w-xs">
              {seedMovie ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-tungsten bg-tungsten-soft px-3 py-1.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {seedMovie.posterUrl && (
                      <img
                        src={seedMovie.posterUrl}
                        alt=""
                        className="h-6 w-4 shrink-0 rounded-xs object-cover"
                      />
                    )}
                    <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                      Seed: {seedMovie.title}
                      {seedMovie.year ? ` (${seedMovie.year})` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSeedMovie(null);
                      setSeedQuery('');
                      setSeedResults([]);
                    }}
                    aria-label="Clear seed film"
                    className="shrink-0 rounded-full p-0.5 text-tungsten hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
                  />
                  <input
                    type="text"
                    value={seedQuery}
                    onChange={(e) => setSeedQuery(e.target.value)}
                    onFocus={() => setSeedFocused(true)}
                    onBlur={() => setTimeout(() => setSeedFocused(false), 160)}
                    placeholder="Start from a film you love…"
                    aria-label="Start from a film you love"
                    className="w-full rounded-xl border border-[#DFD8CA] bg-[#FBF9F5] pl-8 pr-7 py-2 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B86426] dark:border-[#2C2824] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-400 dark:focus-visible:ring-[#E59A4D]"
                  />
                  {seedSearching && (
                    <Loader2
                      size={13}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-stone-400 motion-reduce:animate-none"
                    />
                  )}
                  {seedFocused && seedResults.length > 0 && (
                    <ul
                      role="listbox"
                      aria-label="Matching films"
                      className="programme-card absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl py-1 shadow-xl"
                    >
                      {seedResults.map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              onSelectSeedMovie(m);
                              setSeedQuery('');
                              setSeedResults([]);
                              setSeedFocused(false);
                            }}
                            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-[#EFEAE0] dark:hover:bg-[#25221E] cursor-pointer"
                          >
                            {m.posterUrl ? (
                              <img
                                src={m.posterUrl}
                                alt=""
                                className="h-8 w-5.5 shrink-0 rounded-xs object-cover bg-stone-200 dark:bg-stone-800"
                              />
                            ) : (
                              <span className="h-8 w-5.5 shrink-0 rounded-xs bg-stone-200 dark:bg-stone-800" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                                {m.title}
                              </p>
                              <p className={`truncate text-[11px] ${mutedText}`}>
                                {m.year ?? '—'}
                                {m.directors?.[0] ? ` · ${m.directors[0]}` : ''}
                              </p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {format === 'bracket' && (
            <span className={tungstenChip}>
              <Trophy size={11} aria-hidden="true" />
              8 diverse films · QF → SF → Final
            </span>
          )}
        </div>
      )}

      {/* Band 2: Unified Inline Filter Triggers + Pool Count + Primary CTA Dock */}
      <div className="space-y-2.5 border-t border-[#EAE4D9] pt-5 dark:border-[#2A2622]">
        {deskMode && (
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
            {t('desk.sectionFilters')}
          </h2>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pool filters">
            {filterTabs.map((tab) => {
              const Icon = tab.icon;
              const isOpen = openTab === tab.id;
              const hasCount = tab.count > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isOpen}
                  onClick={() => toggleTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${
                    isOpen
                      ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                      : hasCount
                        ? 'border-[#B86426]/50 bg-tungsten-soft text-stone-900 dark:border-[#E59A4D]/50 dark:text-stone-100'
                        : 'border-[#E5DFD4] bg-transparent text-stone-600 hover:border-stone-400 hover:text-stone-900 dark:border-[#2A2622] dark:text-stone-400 dark:hover:border-stone-600 dark:hover:text-stone-100'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {hasCount && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-serif text-[11px] tabular-nums ${
                        isOpen
                          ? 'bg-stone-50/20 text-stone-50 dark:bg-stone-900/20 dark:text-stone-900'
                          : 'bg-[#B86426] text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}

            {hasAnyFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className={`${quietButton} text-xs cursor-pointer`}
              >
                Reset
              </button>
            )}
          </div>

          {!deskMode && (
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
              {typeof poolSize === 'number' && (
                <span className={`text-xs tabular-nums ${mutedText}`}>
                  {poolSize === 0 ? (
                    '0 films match'
                  ) : (
                    <>
                      <span className="font-serif text-base text-stone-900 dark:text-stone-100">
                        {poolSize.toLocaleString()}
                      </span>{' '}
                      {poolSize === 1 ? 'film' : 'films'}
                    </>
                  )}
                </span>
              )}
              {primaryAction}
            </div>
          )}
        </div>
      </div>

      {/* Expandable Inline Drawer Panel (opens cleanly to whichever tab was clicked) */}
      {openTab && (
        <div className="rounded-xl bg-[#F6F2EA]/90 p-4 space-y-3.5 dark:bg-[#13110F]/90">
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${mutedText}`}>
              {openTab === 'streaming'
                ? 'Playable right now'
                : openTab === 'pace'
                  ? 'Runtime, era & depth'
                  : 'Clear your backlog'}
            </span>
            <button
              type="button"
              onClick={() => setOpenTab(null)}
              className={`${quietButton} py-1 px-2 text-xs cursor-pointer`}
              aria-label="Close filter panel"
            >
              Done <X size={13} aria-hidden="true" />
            </button>
          </div>

          {openTab === 'streaming' && (
            <section className="space-y-3" aria-label="Streaming providers">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-xs ${mutedText}`}>
                  Pick your subscriptions, or leave blank to search all films.
                </p>
                {onChangeRegion && (
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <span className="sr-only">Streaming region</span>
                    <select
                      value={region}
                      onChange={(e) => onChangeRegion(e.target.value)}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs text-stone-800 border border-[#E5DFD4] dark:bg-[#1A1816] dark:border-[#2B2723] dark:text-stone-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
                    >
                      {SUPPORTED_REGIONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} · {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProvider(p.id)}
                    className={chipClass(filters.providers?.includes(p.id))}
                    aria-pressed={Boolean(filters.providers?.includes(p.id))}
                  >
                    <span>{p.name}</span>
                    {p.count > 0 && (
                      <span className="font-serif text-xs tabular-nums opacity-65">{p.count}</span>
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, includeFree: !filters.includeFree })}
                  className={chipClass(Boolean(filters.includeFree))}
                  aria-pressed={Boolean(filters.includeFree)}
                >
                  Free / Ads
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, includeRent: !filters.includeRent })}
                  className={chipClass(Boolean(filters.includeRent))}
                  aria-pressed={Boolean(filters.includeRent)}
                >
                  Rent / Buy
                </button>
              </div>

              {localMedia.enabled && (
                <div className="pt-2.5 flex items-center justify-between gap-3 border-t border-[#E5DFD4] dark:border-[#2B2723]">
                  <span className="text-sm text-stone-700 dark:text-stone-300">
                    Local {localMedia.provider === 'plex' ? 'Plex' : 'Jellyfin'} library
                  </span>
                  <div className="flex rounded-xl bg-[#EFEAE0] p-1 dark:bg-[#25221E]">
                    {[
                      { value: 'off', label: 'Off' },
                      { value: 'prioritize', label: 'Boost' },
                      { value: 'restrict', label: 'Only owned' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeFilters({ ...filters, localMode: opt.value })}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          (filters.localMode || 'off') === opt.value
                            ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                            : 'text-stone-700 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {openTab === 'pace' && (
            <section className="space-y-4" aria-label="Runtime, era, and rounds">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <span className={`block text-xs font-medium ${mutedText}`}>Runtime cap</span>
                  <div className="flex flex-wrap gap-1.5">
                    {RUNTIME_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onChangeFilters({ ...filters, maxRuntime: opt.value })}
                        className={chipClass((filters.maxRuntime ?? null) === opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className={`block text-xs font-medium ${mutedText}`}>Decades</span>
                  <div className="flex flex-wrap gap-1.5">
                    {decades.map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => toggleDecade(dec)}
                        className={chipClass(filters.decades?.includes(dec))}
                      >
                        {dec}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD4] pt-3 dark:border-[#2B2723]">
                <div>
                  <span className="text-sm font-medium text-stone-800 dark:text-stone-200">
                    Discovery dial
                  </span>
                  <p className={`text-xs ${mutedText}`}>Balance beloved classics vs. hidden gems</p>
                </div>
                <div className="flex rounded-xl bg-[#EFEAE0] p-1 dark:bg-[#25221E]">
                  {DISCOVERY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, discovery: opt.value })}
                      className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        (filters.discovery || 'balanced') === opt.value
                          ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                          : 'text-stone-700 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E5DFD4] pt-3 dark:border-[#2B2723]">
                <div>
                  <span className="text-sm font-medium text-stone-800 dark:text-stone-200">
                    Calibration rounds
                  </span>
                  <p className={`text-xs ${mutedText}`}>5–7 pairwise choices (~30 seconds)</p>
                </div>
                <div className="flex rounded-xl bg-[#EFEAE0] p-1 dark:bg-[#25221E]">
                  {ROUND_OPTIONS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, totalRounds: n })}
                      className={`rounded-lg px-3.5 py-1 text-sm font-serif tabular-nums transition-colors cursor-pointer ${
                        (filters.totalRounds || 6) === n
                          ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                          : 'text-stone-700 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {openTab === 'watchlist' && (
            <section className="space-y-3" aria-label="Watchlist importer">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-xs ${mutedText}`}>
                  Drop in a Letterboxd <code className="font-mono">watchlist.csv</code> or paste titles.
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={parsing}
                    onClick={() => {
                      setWatchlistText(SAMPLE_WATCHLIST);
                      handleParseText(SAMPLE_WATCHLIST);
                    }}
                    className={`${quietButton} text-xs cursor-pointer`}
                  >
                    Try sample list
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                  >
                    <Upload size={14} aria-hidden="true" />
                    Upload CSV
                  </button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleFileDrop}
                className={`rounded-xl transition-colors ${
                  dragOver ? 'ring-2 ring-[#B86426] dark:ring-[#E59A4D] bg-tungsten-soft' : ''
                }`}
              >
                <textarea
                  rows={compact ? 2 : 3}
                  value={watchlistText}
                  onChange={(e) => setWatchlistText(e.target.value)}
                  placeholder={'Drag & drop Letterboxd watchlist.csv here, or paste titles (one per line)…\ne.g. Parasite (2019)\nIn the Mood for Love'}
                  className={`${inputClass} text-sm resize-y`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`text-xs ${mutedText}`}>
                  {watchlistInfo ? (
                    <div className="space-y-0.5">
                      <p className="inline-flex items-center gap-1.5">
                        <Check size={13} className="text-stone-900 dark:text-stone-100" aria-hidden="true" />
                        Matched{' '}
                        <strong className="font-medium text-stone-900 dark:text-stone-100">
                          {watchlistInfo.matchedIds.length} of {watchlistInfo.total}
                        </strong>{' '}
                        ({Math.round(watchlistInfo.matchRate * 100)}%) — calibration locked to your list.
                      </p>
                      {watchlistInfo.unmatched?.length > 0 && (
                        <p className="opacity-80">
                          Not in catalog: {watchlistInfo.unmatched.slice(0, 4).join(', ')}
                          {watchlistInfo.unmatched.length > 4
                            ? ` +${watchlistInfo.unmatched.length - 4} more`
                            : ''}
                        </p>
                      )}
                    </div>
                  ) : parseError ? (
                    <span>{parseError}</span>
                  ) : (
                    <span>Calibrate strictly against movies you already mean to watch.</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {watchlistInfo && (
                    <button type="button" onClick={clearWatchlist} className={`${quietButton} text-xs cursor-pointer`}>
                      Clear list
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!watchlistText.trim() || parsing}
                    onClick={() => handleParseText(watchlistText)}
                    className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                  >
                    {parsing && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />}
                    {parsing ? 'Matching…' : 'Apply list'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
