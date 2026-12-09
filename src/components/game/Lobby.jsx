import React, { useRef, useState } from 'react';
import { Check, Copy, Crown, LogOut, Play, QrCode as QrIcon, Share2, Loader2, Upload } from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import ContextBar from '../ContextBar';
import QrCode from '../QrCode';
import { useGame } from '../../game/useGame';
import { errorMessage } from '../../game/errors';
import { inputClass, primaryButton, secondaryButton, quietButton, tagChip, mutedText } from '../ui';

function shareLink(code) {
  const url = new URL(window.location.href);
  url.search = `?room=${code}`;
  url.hash = '';
  return url.toString();
}

export default function Lobby({ meta }) {
  const { room, me, setRoomFilters, mergeRoomWatchlist, startCalibration, leave } = useGame();
  const [watchlistInfo, setWatchlistInfo] = useState(null);
  const [guestWatchlistText, setGuestWatchlistText] = useState('');
  const [guestMergeStatus, setGuestMergeStatus] = useState(null);
  const [merging, setMerging] = useState(false);
  const guestFileRef = useRef(null);
  const [copied, setCopied] = useState(null); // 'link' | 'code'
  const [qrOpen, setQrOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);

  const isHost = me?.isHost;
  const host = room.players.find((p) => p.isHost);
  const link = shareLink(room.code);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const combinedWatchlistCount = room.filters?.watchlistIds?.length ?? 0;

  // Build concise summary tags of the host's active room filters for guests.
  const activeFilterSummary = [];
  if (room.filters?.moodPreset) {
    const moodObj = meta?.moodPresets?.find((m) => m.id === room.filters.moodPreset);
    activeFilterSummary.push(moodObj ? moodObj.label : room.filters.moodPreset);
  }
  if (room.filters?.providers?.length) {
    const names = room.filters.providers
      .map((id) => meta?.providers?.find((p) => p.id === id)?.name)
      .filter(Boolean);
    if (names.length) activeFilterSummary.push(names.slice(0, 3).join(', '));
  }
  if (room.filters?.maxRuntime) activeFilterSummary.push(`≤ ${room.filters.maxRuntime}m`);
  if (room.filters?.decades?.length) activeFilterSummary.push(room.filters.decades.join(', '));
  if (room.filters?.discovery === 'popular') activeFilterSummary.push('Crowd-pleasers');
  if (room.filters?.discovery === 'deep_cuts') activeFilterSummary.push('Deep cuts');
  if (combinedWatchlistCount > 0) activeFilterSummary.push(`Watchlist (${combinedWatchlistCount})`);

  async function handleMergeGuestWatchlist(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return;
    setMerging(true);
    setGuestMergeStatus(null);
    const reply = await mergeRoomWatchlist({ text: trimmed });
    setMerging(false);
    if (reply.ok) {
      setGuestWatchlistText('');
      setGuestMergeStatus(
        reply.added > 0
          ? `Added ${reply.added} film${reply.added === 1 ? '' : 's'} to the combined watchlist (${reply.totalWatchlist} total).`
          : `Matched ${reply.matchedCount} of ${reply.totalInput} (already in combined list).`
      );
    } else {
      setGuestMergeStatus(errorMessage(reply.error));
    }
  }

  function handleGuestFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleMergeGuestWatchlist(String(reader.result || ''));
    reader.readAsText(file);
    event.target.value = '';
  }

  async function copy(kind, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: 'Movie Match',
        text: `Join my Movie Match consensus room: ${room.code}`,
        url: link,
      });
    } catch {
      // Dismissed share sheet.
    }
  }

  async function handleFilterChange(nextFilters) {
    setError(null);
    await setRoomFilters(nextFilters);
  }

  async function start() {
    setStarting(true);
    setError(null);
    const reply = await startCalibration({
      totalRounds: room.filters?.totalRounds || room.totalRounds || 6,
      filters: room.filters,
    });
    setStarting(false);
    if (!reply.ok) setError(reply.error);
  }

  return (
    <div className="min-h-full ambient-bg flex flex-col">
      <header className="flex items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={leave} className={quietButton}>
          <LogOut size={16} aria-hidden="true" />
          Leave
        </button>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex justify-center px-4 pb-10 pt-6 sm:pt-10">
        <div className="w-full max-w-lg space-y-8">
          <section className="text-center" aria-labelledby="room-code-heading">
            <h1 id="room-code-heading" className="sr-only">
              Room {room.code}
            </h1>
            <p
              className="font-serif text-7xl leading-none tracking-[0.12em] text-stone-900 dark:text-stone-50 tabular-nums"
              aria-hidden="true"
            >
              {room.code}
            </p>
            <p className={`mt-3 text-sm ${mutedText}`}>
              Share this code so everyone can calibrate in parallel on their own phone.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {canNativeShare ? (
                <button type="button" onClick={share} className={`${secondaryButton} cursor-pointer`}>
                  <Share2 size={18} aria-hidden="true" />
                  Share invite
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => copy('link', link)}
                  className={`${secondaryButton} cursor-pointer`}
                >
                  {copied === 'link' ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <Share2 size={18} aria-hidden="true" />
                  )}
                  {copied === 'link' ? 'Link copied' : 'Copy invite link'}
                </button>
              )}
              <button
                type="button"
                onClick={() => copy('code', room.code)}
                className={`${secondaryButton} cursor-pointer`}
                aria-label="Copy room code"
              >
                {copied === 'code' ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <Copy size={18} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setQrOpen((o) => !o)}
                aria-expanded={qrOpen}
                className={`${secondaryButton} cursor-pointer`}
                aria-label="Toggle couch QR code"
              >
                <QrIcon size={18} aria-hidden="true" />
                <span className="text-sm">{qrOpen ? 'Hide QR' : 'QR'}</span>
              </button>
            </div>
            {qrOpen && (
              <div className="mt-5 inline-flex flex-col items-center gap-2 programme-card rounded-2xl p-4">
                <QrCode value={link} size={136} label={`Scan to join Movie Match room ${room.code}`} />
                <p className={`text-xs ${mutedText}`}>Scan on any phone to join room {room.code}</p>
              </div>
            )}
          </section>

          <section aria-labelledby="players-heading">
            <div className="flex items-baseline justify-between">
              <h2 id="players-heading" className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                Watching together
              </h2>
              <span className={`text-sm tabular-nums ${mutedText}`}>
                {room.players.length} of 8
                {room.poolSize ? ` · ${room.poolSize.toLocaleString()} films in pool` : ''}
              </span>
            </div>
            <ul className="mt-3 divide-y divide-stone-200 border-y border-stone-200 dark:divide-stone-800 dark:border-stone-800">
              {room.players.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <span
                    className="grid h-8 w-8 place-items-center rounded-full bg-stone-200 text-sm font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200"
                    aria-hidden="true"
                  >
                    {p.name.charAt(0).toUpperCase()}
                  </span>
                  <span
                    className={`flex-1 ${
                      p.connected
                        ? 'text-stone-900 dark:text-stone-100'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {p.name}
                    {p.id === room.you && <span className={`ml-1.5 text-sm ${mutedText}`}>(you)</span>}
                    {!p.connected && <span className={`ml-1.5 text-sm ${mutedText}`}>away</span>}
                  </span>
                  {p.isHost && (
                    <span className={`flex items-center gap-1 text-sm ${mutedText}`}>
                      <Crown size={15} aria-hidden="true" />
                      Host
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {isHost ? (
            <section aria-label="Room filters" className="programme-card rounded-2xl p-4 sm:p-5">
              <ContextBar
                meta={meta}
                filters={room.filters || {}}
                onChangeFilters={handleFilterChange}
                watchlistInfo={watchlistInfo}
                onWatchlistChange={setWatchlistInfo}
                poolSize={room.poolSize}
                compact
              />
            </section>
          ) : (
            <div className="space-y-4">
              {/* Read-only summary of host's active room settings */}
              <section aria-label="Room settings" className="programme-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${mutedText}`}>
                    Host&apos;s pool settings
                  </span>
                  <span className={`text-xs tabular-nums ${mutedText}`}>
                    {room.totalRounds || 6} rounds
                  </span>
                </div>
                {activeFilterSummary.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeFilterSummary.map((label) => (
                      <span key={label} className={tagChip}>
                        {label}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className={`text-xs ${mutedText}`}>Full catalog · Open Night mood</p>
                )}
              </section>

              <section
                aria-label="Combined watchlist"
                className="programme-card rounded-2xl p-4 sm:p-5 space-y-3"
              >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-stone-900 dark:text-stone-100">
                    Contribute to the room&apos;s watchlist
                  </h2>
                  <p className={`text-xs ${mutedText}`}>
                    {combinedWatchlistCount > 0
                      ? `Combined watchlist currently has ${combinedWatchlistCount} films.`
                      : 'Optional: merge your Letterboxd CSV or pasted titles into the shared pool.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => guestFileRef.current?.click()}
                  className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                >
                  <Upload size={14} aria-hidden="true" />
                  Upload CSV
                </button>
                <input
                  ref={guestFileRef}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  onChange={handleGuestFile}
                  className="sr-only"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={guestWatchlistText}
                  onChange={(e) => setGuestWatchlistText(e.target.value)}
                  placeholder="Paste titles (comma-separated)…"
                  className={`${inputClass} py-2 text-sm`}
                />
                <button
                  type="button"
                  disabled={!guestWatchlistText.trim() || merging}
                  onClick={() => handleMergeGuestWatchlist(guestWatchlistText)}
                  className={`${secondaryButton} shrink-0 py-2 px-3 text-xs cursor-pointer`}
                >
                  {merging ? 'Adding…' : 'Merge'}
                </button>
              </div>
              {guestMergeStatus && (
                <p role="status" className={`text-xs ${mutedText}`}>
                  {guestMergeStatus}
                </p>
              )}
            </section>
            </div>
          )}

          <section className="space-y-3" aria-label="Start calibration">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={start}
                  disabled={starting}
                  className={`${primaryButton} w-full cursor-pointer`}
                >
                  {starting ? (
                    <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Play size={18} aria-hidden="true" />
                  )}
                  {starting ? 'Starting calibration…' : 'Start parallel calibration'}
                </button>
                <p className={`text-center text-xs ${mutedText}`}>
                  Each player gets {room.filters?.totalRounds || room.totalRounds || 6} quick pairwise picks — no waiting for turns.
                </p>
              </>
            ) : (
              <p className={`text-center text-sm ${mutedText}`}>
                Waiting for {host?.name ?? 'the host'} to start calibration…
              </p>
            )}
            {error && (
              <p role="alert" className="text-center text-sm text-stone-700 dark:text-stone-300">
                {errorMessage(error)}
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
