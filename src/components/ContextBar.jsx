import React, { useRef, useState } from 'react';
import {
  SlidersHorizontal,
  Upload,
  X,
  Check,
  Loader2,
  Tv,
  Clock,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import { parseWatchlist, SUPPORTED_REGIONS } from '../api/soloApi';
import { inputClass, secondaryButton, quietButton, mutedText } from './ui';

const RUNTIME_OPTIONS = [
  { label: 'Any length', value: null },
  { label: '≤ 100m', value: 100 },
  { label: '≤ 120m', value: 120 },
  { label: '≤ 150m', value: 150 },
];

const ROUND_OPTIONS = [5, 6, 7];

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

function pillClass(active) {
  return `inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
    active
      ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
      : 'border-stone-300/90 bg-white/50 text-stone-700 hover:border-stone-500 hover:bg-stone-200/50 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-300 dark:hover:border-stone-500 dark:hover:bg-stone-800/60'
  }`;
}

export default function ContextBar({
  meta, // { providers, decades, moodPresets, localMedia, catalogCount }
  filters,
  onChangeFilters,
  watchlistInfo, // { matchedIds, matched, unmatched, total, matchRate } | null
  onWatchlistChange,
  poolSize = null,
  region = 'US',
  onChangeRegion = null,
  compact = false,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('streaming'); // 'streaming' | 'pace' | 'watchlist'
  const [watchlistText, setWatchlistText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState(null);
  const fileRef = useRef(null);

  const providers = meta?.providers ?? [];
  const decades = meta?.decades ?? ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];
  const moodPresets = meta?.moodPresets ?? [];
  const localMedia = meta?.localMedia ?? { enabled: false, provider: null };
  const activeMoodObj = moodPresets.find((m) => m.id === filters.moodPreset) || null;

  const streamingCount =
    (filters.providers?.length || 0) +
    (filters.includeFree ? 1 : 0) +
    (filters.includeRent ? 1 : 0) +
    (filters.localMode && filters.localMode !== 'off' ? 1 : 0);
  const paceCount = (filters.maxRuntime ? 1 : 0) + (filters.decades?.length || 0);
  const watchlistCount = filters.watchlistIds?.length || 0;
  const totalFilterBadges =
    (streamingCount > 0 ? 1 : 0) + (paceCount > 0 ? 1 : 0) + (watchlistCount > 0 ? 1 : 0);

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
      moodPreset: filters.moodPreset === moodId ? null : moodId,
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
      totalRounds: filters.totalRounds || 6,
    });
  }

  const tabs = [
    { id: 'streaming', label: 'Streaming', icon: Tv, count: streamingCount },
    { id: 'pace', label: 'Runtime & Era', icon: Clock, count: paceCount },
    { id: 'watchlist', label: 'Watchlist', icon: ListChecks, count: watchlistCount },
  ];

  return (
    <div className="space-y-4">
      {/* Quick Mood Presets Strip */}
      {moodPresets.length > 0 && (
        <div>
          <div className="flex items-baseline justify-between mb-2.5">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] ${mutedText}`}>
              <Sparkles size={12} aria-hidden="true" />
              Optional starting mood
            </span>
            {activeMoodObj ? (
              <div className="flex items-center gap-2 text-xs">
                <span className={`hidden sm:inline ${mutedText}`}>{activeMoodObj.description}</span>
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, moodPreset: null })}
                  className={`underline underline-offset-2 ${mutedText} hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer`}
                >
                  Clear
                </button>
              </div>
            ) : (
              <span className={`text-xs ${mutedText}`}>Or leave blank to explore broadly</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Mood presets">
            {moodPresets.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMood(m.id)}
                title={m.description}
                className={pillClass(filters.moodPreset === m.id)}
                aria-pressed={filters.moodPreset === m.id}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Utility Drawer Trigger + Live Pool Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-stone-200/80 pt-3.5 dark:border-stone-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            className={`${secondaryButton} py-2 px-3.5 text-sm cursor-pointer ${
              drawerOpen ? 'bg-stone-200/60 dark:bg-stone-800/70' : ''
            }`}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Refine pool</span>
            {totalFilterBadges > 0 && (
              <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-stone-900 px-1.5 text-xs font-serif tabular-nums text-stone-50 dark:bg-stone-100 dark:text-stone-900">
                {totalFilterBadges}
              </span>
            )}
          </button>

          {watchlistInfo?.matchedIds?.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1 text-xs text-stone-50 dark:bg-stone-100 dark:text-stone-900">
              <Check size={12} aria-hidden="true" />
              Watchlist · {watchlistInfo.matchedIds.length}
              <button
                type="button"
                onClick={clearWatchlist}
                className="ml-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                aria-label="Clear watchlist"
              >
                <X size={12} />
              </button>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {typeof poolSize === 'number' && (
            <span className={`text-xs tabular-nums ${mutedText}`}>
              {poolSize === 0 ? (
                '0 films match — relax a filter'
              ) : (
                <>
                  <span className="font-serif text-base text-stone-900 dark:text-stone-100">
                    {poolSize.toLocaleString()}
                  </span>{' '}
                  {poolSize === 1 ? 'film' : 'films'} ready
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Tabbed Utility Drawer */}
      {drawerOpen && (
        <div className="rounded-2xl border border-stone-300 bg-white/75 p-4 sm:p-5 space-y-4 dark:border-stone-700 dark:bg-stone-900/65">
          {/* Drawer Header + Segmented Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-stone-800">
            <div className="flex flex-wrap rounded-xl border border-stone-300 p-1 dark:border-stone-700" role="tablist">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                        : 'text-stone-700 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <Icon size={13} aria-hidden="true" />
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span className="font-serif tabular-nums opacity-80">({tab.count})</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              {totalFilterBadges > 0 && (
                <button type="button" onClick={resetAllFilters} className={`${quietButton} text-xs cursor-pointer`}>
                  Reset all
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className={`${quietButton} cursor-pointer`}
                aria-label="Close filters"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Tab 1: Streaming Providers & Local Media */}
          {activeTab === 'streaming' && (
            <section className="space-y-3" aria-label="Streaming providers">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-xs ${mutedText}`}>
                  Restrict to services you subscribe to, or leave blank for the full catalog.
                </p>
                {onChangeRegion && (
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <span className="sr-only">Streaming region</span>
                    <select
                      value={region}
                      onChange={(e) => onChangeRegion(e.target.value)}
                      className="rounded-lg border border-stone-300 bg-white/80 px-2.5 py-1 text-xs text-stone-800 dark:border-stone-700 dark:bg-stone-900/80 dark:text-stone-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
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
                    className={pillClass(filters.providers?.includes(p.id))}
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
                  className={pillClass(Boolean(filters.includeFree))}
                  aria-pressed={Boolean(filters.includeFree)}
                >
                  Free / Ads
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, includeRent: !filters.includeRent })}
                  className={pillClass(Boolean(filters.includeRent))}
                  aria-pressed={Boolean(filters.includeRent)}
                >
                  Rent / Buy
                </button>
              </div>

              {localMedia.enabled && (
                <div className="pt-2 flex items-center justify-between gap-3 border-t border-stone-200 dark:border-stone-800">
                  <span className="text-sm text-stone-700 dark:text-stone-300">
                    Local {localMedia.provider === 'plex' ? 'Plex' : 'Jellyfin'} library
                  </span>
                  <div className="flex rounded-xl border border-stone-300 p-1 dark:border-stone-700">
                    {[
                      { value: 'off', label: 'Off' },
                      { value: 'prioritize', label: 'Boost' },
                      { value: 'restrict', label: 'Only owned' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeFilters({ ...filters, localMode: opt.value })}
                        className={`rounded-lg px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                          (filters.localMode || 'off') === opt.value
                            ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                            : 'text-stone-700 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800/60'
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

          {/* Tab 2: Runtime, Era & Calibration Depth */}
          {activeTab === 'pace' && (
            <section className="space-y-4" aria-label="Runtime, era, and rounds">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <span className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-700 dark:text-stone-300">
                    Runtime cap
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {RUNTIME_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onChangeFilters({ ...filters, maxRuntime: opt.value })}
                        className={pillClass((filters.maxRuntime ?? null) === opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-700 dark:text-stone-300">
                    Decades
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {decades.map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => toggleDecade(dec)}
                        className={pillClass(filters.decades?.includes(dec))}
                      >
                        {dec}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-stone-200 pt-3.5 dark:border-stone-800">
                <div>
                  <span className="text-sm font-medium text-stone-800 dark:text-stone-200">
                    Calibration rounds
                  </span>
                  <p className={`text-xs ${mutedText}`}>5–7 fast pairwise choices (~30s)</p>
                </div>
                <div className="flex rounded-xl border border-stone-300 p-1 dark:border-stone-700">
                  {ROUND_OPTIONS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, totalRounds: n })}
                      className={`rounded-lg px-3.5 py-1 text-sm font-serif tabular-nums transition-colors cursor-pointer ${
                        (filters.totalRounds || 6) === n
                          ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900'
                          : 'text-stone-700 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Tab 3: Watchlist Clearing */}
          {activeTab === 'watchlist' && (
            <section className="space-y-3" aria-label="Watchlist importer">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-xs ${mutedText}`}>
                  Drop in a Letterboxd <code className="font-mono">watchlist.csv</code> or paste titles to clear your backlog.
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
                      <p>
                        Matched{' '}
                        <strong className="font-medium text-stone-900 dark:text-stone-100">
                          {watchlistInfo.matchedIds.length} of {watchlistInfo.total}
                        </strong>{' '}
                        ({Math.round(watchlistInfo.matchRate * 100)}%) — locked to your list.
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
