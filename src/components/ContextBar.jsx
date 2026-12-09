import React, { useRef, useState } from 'react';
import {
  Upload,
  X,
  Check,
  Loader2,
  Tv,
  Clock,
  ListChecks,
} from 'lucide-react';
import { parseWatchlist, SUPPORTED_REGIONS } from '../api/soloApi';
import MoodSelector from './MoodSelector';
import { inputClass, secondaryButton, quietButton, mutedText } from './ui';

const RUNTIME_OPTIONS = [
  { label: 'Any length', value: null },
  { label: '≤ 100m', value: 100 },
  { label: '≤ 120m', value: 120 },
  { label: '≤ 150m', value: 150 },
];

const ROUND_OPTIONS = [5, 6, 7];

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
  compact = false,
  primaryAction = null, // optional right-aligned CTA rendered inside the unified bottom dock
}) {
  const [openTab, setOpenTab] = useState(null); // null | 'streaming' | 'pace' | 'watchlist'
  const [watchlistText, setWatchlistText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState(null);
  const fileRef = useRef(null);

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
  const hasAnyFilter = streamingCount > 0 || paceCount > 0 || watchlistCount > 0 || Boolean(filters.moodPreset);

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

  function resetAllFilters() {
    clearWatchlist();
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
      totalRounds: filters.totalRounds || 6,
    });
  }

  const filterTabs = [
    { id: 'streaming', label: 'Streaming', icon: Tv, count: streamingCount },
    { id: 'pace', label: 'Runtime & Era', icon: Clock, count: paceCount },
    { id: 'watchlist', label: 'Watchlist', icon: ListChecks, count: watchlistCount },
  ];

  return (
    <div className="space-y-4">
      {/* Band 1: Bespoke Animated Cinema Mood Vignette Grid */}
      <MoodSelector
        moodPresets={moodPresets}
        selectedMood={filters.moodPreset ?? null}
        onSelectMood={setMood}
        compact={compact}
      />

      {/* Band 2: Unified Inline Filter Triggers + Pool Count + Primary CTA Dock */}
      <div className="flex flex-col gap-3 border-t border-[#EAE4D9] pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2A2622]">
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
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
                  isOpen
                    ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                    : hasCount
                      ? 'bg-[#E5DEC9] text-stone-900 dark:bg-[#312D27] dark:text-stone-100'
                      : 'bg-transparent text-stone-600 hover:bg-[#EFEAE0] hover:text-stone-900 dark:text-stone-400 dark:hover:bg-[#25221E] dark:hover:text-stone-100'
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
                {hasCount && (
                  <span
                    className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-serif text-[11px] tabular-nums ${
                      isOpen
                        ? 'bg-stone-50/20 text-stone-50 dark:bg-stone-900/20 dark:text-stone-900'
                        : 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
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

              <textarea
                rows={compact ? 2 : 3}
                value={watchlistText}
                onChange={(e) => setWatchlistText(e.target.value)}
                placeholder={'Paste titles (one per line) or upload Letterboxd watchlist.csv…\ne.g. Parasite (2019)\nIn the Mood for Love'}
                className={`${inputClass} text-sm resize-y`}
              />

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
