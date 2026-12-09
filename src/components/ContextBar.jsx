import React, { useRef, useState } from 'react';
import { SlidersHorizontal, Upload, X, Check, Loader2, Tv, Clock, ListFilter } from 'lucide-react';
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
  return `inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 ${
    active
      ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
      : 'border-stone-300 text-stone-700 hover:bg-stone-200/60 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800/60'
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
  const [watchlistText, setWatchlistText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState(null);
  const fileRef = useRef(null);

  const providers = meta?.providers ?? [];
  const decades = meta?.decades ?? ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];
  const moodPresets = meta?.moodPresets ?? [];
  const localMedia = meta?.localMedia ?? { enabled: false, provider: null };

  const activeFilterCount =
    (filters.providers?.length ? 1 : 0) +
    (filters.includeFree ? 1 : 0) +
    (filters.includeRent ? 1 : 0) +
    (filters.maxRuntime ? 1 : 0) +
    (filters.decades?.length ? 1 : 0) +
    (filters.watchlistIds?.length ? 1 : 0) +
    (filters.localMode && filters.localMode !== 'off' ? 1 : 0);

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

  return (
    <div className="space-y-4">
      {/* Quick Mood Presets Strip */}
      {moodPresets.length > 0 && (
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className={`text-xs uppercase tracking-[0.06em] ${mutedText}`}>Tonight&apos;s mood</span>
            {filters.moodPreset && (
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, moodPreset: null })}
                className={`text-xs underline underline-offset-2 ${mutedText} hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer`}
              >
                Clear mood
              </button>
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

      {/* Utility Drawer Trigger + Active Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          aria-expanded={drawerOpen}
          className={`${secondaryButton} py-2 px-3.5 text-sm`}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>Streaming, runtime &amp; watchlist</span>
          {activeFilterCount > 0 && (
            <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-stone-900 px-1.5 text-xs font-serif tabular-nums text-stone-50 dark:bg-stone-100 dark:text-stone-900">
              {activeFilterCount}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {watchlistInfo?.matchedIds?.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1 text-xs text-stone-50 dark:bg-stone-100 dark:text-stone-900">
              <Check size={12} aria-hidden="true" />
              Watchlist: {watchlistInfo.matchedIds.length} films
              <button
                type="button"
                onClick={clearWatchlist}
                className="ml-1 opacity-75 hover:opacity-100 cursor-pointer"
                aria-label="Clear watchlist"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {typeof poolSize === 'number' && (
            <span className={`text-xs tabular-nums ${mutedText}`}>
              {poolSize === 0 ? (
                '0 films match — relax a filter'
              ) : (
                <>
                  <span className="font-serif text-sm text-stone-900 dark:text-stone-100">
                    {poolSize.toLocaleString()}
                  </span>{' '}
                  {poolSize === 1 ? 'film' : 'films'} ready
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Utility Drawer Panel */}
      {drawerOpen && (
        <div className="rounded-2xl border border-stone-300 bg-white/60 p-4 sm:p-5 space-y-5 dark:border-stone-700 dark:bg-stone-900/50">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-stone-800">
            <h2 className="font-serif text-xl text-stone-900 dark:text-stone-50">
              Filter tonight&apos;s pool
            </h2>
            <div className="flex items-center gap-2">
              {activeFilterCount > 0 && (
                <button type="button" onClick={resetAllFilters} className={quietButton}>
                  Reset all
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className={quietButton}
                aria-label="Close filters"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* 1. Playable-Right-Now Streaming Providers */}
          <section className="space-y-2.5" aria-labelledby="providers-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="providers-heading" className="flex items-center gap-1.5 text-sm font-medium text-stone-800 dark:text-stone-200">
                <Tv size={15} aria-hidden="true" />
                Where you watch
              </h3>
              <div className="flex items-center gap-2">
                {onChangeRegion && (
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <span className="sr-only">Streaming region</span>
                    <select
                      value={region}
                      onChange={(e) => onChangeRegion(e.target.value)}
                      className="rounded-lg border border-stone-300 bg-white/80 px-2 py-1 text-xs text-stone-800 dark:border-stone-700 dark:bg-stone-900/80 dark:text-stone-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
                    >
                      {SUPPORTED_REGIONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} · {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <span className={`hidden sm:inline text-xs ${mutedText}`}>
                  Leave blank for all
                </span>
              </div>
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
              <div className="pt-2 flex items-center justify-between gap-3">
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

          {/* 2. Runtime & Era */}
          <section className="grid gap-4 sm:grid-cols-2" aria-label="Runtime and era">
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-sm font-medium text-stone-800 dark:text-stone-200">
                <Clock size={15} aria-hidden="true" />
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
              <span className="flex items-center gap-1.5 text-sm font-medium text-stone-800 dark:text-stone-200">
                <ListFilter size={15} aria-hidden="true" />
                Era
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
          </section>

          {/* 3. Watchlist Clearing (Letterboxd CSV or Paste) */}
          <section className="space-y-2.5 border-t border-stone-200 pt-4 dark:border-stone-800" aria-labelledby="watchlist-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="watchlist-heading" className="text-sm font-medium text-stone-800 dark:text-stone-200">
                Clear your watchlist (Letterboxd CSV or paste titles)
              </h3>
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
                  <span>Calibrate strictly against films you already plan to watch.</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {watchlistInfo && (
                  <button type="button" onClick={clearWatchlist} className={quietButton}>
                    Clear list
                  </button>
                )}
                <button
                  type="button"
                  disabled={!watchlistText.trim() || parsing}
                  onClick={() => handleParseText(watchlistText)}
                  className={`${secondaryButton} py-1.5 px-3 text-xs`}
                >
                  {parsing && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />}
                  {parsing ? 'Matching…' : 'Apply list'}
                </button>
              </div>
            </div>
          </section>

          {/* 4. Calibration Rounds (5-7) */}
          <section className="flex items-center justify-between border-t border-stone-200 pt-4 dark:border-stone-800">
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
          </section>
        </div>
      )}
    </div>
  );
}
