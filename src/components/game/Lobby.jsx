import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  QrCode as QrIcon,
  Send,
  Share2,
  ShieldBan,
  Sparkles,
  Trophy,
  Tv,
  Loader2,
  Upload,
} from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import ContextBar from '../ContextBar';
import QrCode from '../QrCode';
import { useGame } from '../../game/useGame';
import { useAuth } from '../../context/auth';
import { useLanguage } from '../../context/language';
import { errorMessage } from '../../game/errors';
import { inputClass, primaryButton, secondaryButton, quietButton, tagChip, tungstenButton, tungstenChip, mutedText } from '../ui';

const DEALBREAKER_GENRES = ['Horror', 'Romance', 'Animation', 'Documentary', 'War', 'Musical'];

function tvLink(code) {
  const url = new URL(window.location.href);
  url.search = `?tv=${code}`;
  url.hash = '';
  return url.toString();
}

function shareLink(code) {
  const url = new URL(window.location.href);
  url.search = `?room=${code}`;
  url.hash = '';
  return url.toString();
}

export default function Lobby({ meta }) {
  const { room, me, setRoomFilters, setDealbreaker, mergeRoomWatchlist, startCalibration, inviteFriend, leave } =
    useGame();
  const { user, friendsData } = useAuth();
  const { t } = useLanguage();
  const [invitedIds, setInvitedIds] = useState(() => new Set());
  const [watchlistInfo, setWatchlistInfo] = useState(null);
  const [guestWatchlistText, setGuestWatchlistText] = useState('');
  const [guestMergeStatus, setGuestMergeStatus] = useState(null);
  const [merging, setMerging] = useState(false);
  const guestFileRef = useRef(null);
  const [copied, setCopied] = useState(null); // 'link' | 'code'
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedMode, setSelectedMode] = useState('calibration'); // 'calibration' | 'showdown'
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);

  const myDb = room.myDealbreaker || {};
  const updateMyDealbreaker = (patch) => {
    setDealbreaker({ ...myDb, ...patch });
  };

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
      roomMode: selectedMode,
    });
    setStarting(false);
    if (!reply.ok) setError(reply.error);
  }

  return (
    <div className="min-h-full ambient-bg flex flex-col">
      <header className="flex items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={leave} className={`${quietButton} cursor-pointer`}>
          <LogOut size={16} aria-hidden="true" />
          {t('round.leave')}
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
              <a
                href={tvLink(room.code)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${secondaryButton} cursor-pointer`}
                title="Open Big-Screen TV spectator display for your living room"
              >
                <Tv size={18} aria-hidden="true" />
                <span className="text-sm">TV Display</span>
              </a>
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

            {/* 1-Click Live Friend Invites (when signed in) */}
            {user && friendsData?.friends?.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${mutedText}`}>
                  Invite friends in 1 click
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {friendsData.friends.map((f) => {
                    const sent = invitedIds.has(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={sent}
                        onClick={async () => {
                          const reply = await inviteFriend(f.id);
                          if (reply.ok) {
                            setInvitedIds((prev) => new Set([...prev, f.id]));
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer disabled:cursor-default ${
                          sent
                            ? 'border-tungsten bg-tungsten-soft text-tungsten'
                            : 'border-[#E5DFD4] bg-white/75 text-stone-800 hover:border-tungsten dark:border-[#2B2723] dark:bg-[#1A1816] dark:text-stone-200'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${f.online ? 'bg-emerald-500' : 'bg-stone-400'}`}
                        />
                        <span>{f.name}</span>
                        {sent ? (
                          <Check size={11} aria-hidden="true" />
                        ) : (
                          <Send size={11} className="text-tungsten" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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

          {/* Secret Personal Dealbreakers (Anonymous — every player gets 1) */}
          <section aria-label="Secret personal dealbreaker" className="programme-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldBan size={15} className="text-tungsten" aria-hidden="true" />
                <h2 className="text-sm font-medium text-stone-900 dark:text-stone-100">
                  Your secret dealbreaker
                </h2>
              </div>
              {room.dealbreakerCount > 0 && (
                <span className={tungstenChip}>
                  {room.dealbreakerCount} active ({room.anonymousDealbreakers?.join(' · ')})
                </span>
              )}
            </div>
            <p className={`text-xs ${mutedText}`}>
              Silently enforced on tonight&apos;s pool — nobody sees who set which rule.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEALBREAKER_GENRES.map((genre) => {
                const active = myDb.noGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => updateMyDealbreaker({ noGenre: active ? null : genre })}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-stone-900 text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                        : 'bg-[#EFEAE0]/90 text-stone-700 hover:bg-[#E5DEC9] dark:bg-[#25221E] dark:text-stone-300'
                    }`}
                  >
                    No {genre}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => updateMyDealbreaker({ maxRuntime: myDb.maxRuntime === 120 ? null : 120 })}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  myDb.maxRuntime === 120
                    ? 'bg-stone-900 text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                    : 'bg-[#EFEAE0]/90 text-stone-700 hover:bg-[#E5DEC9] dark:bg-[#25221E] dark:text-stone-300'
                }`}
              >
                Under 2h
              </button>
              <button
                type="button"
                onClick={() => updateMyDealbreaker({ minYear: myDb.minYear === 1995 ? null : 1995 })}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  myDb.minYear === 1995
                    ? 'bg-stone-900 text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                    : 'bg-[#EFEAE0]/90 text-stone-700 hover:bg-[#E5DEC9] dark:bg-[#25221E] dark:text-stone-300'
                }`}
              >
                1995 or newer
              </button>
            </div>
          </section>

          <section className="space-y-3" aria-label="Start calibration">
            {isHost ? (
              <>
                <div
                  role="radiogroup"
                  aria-label="Group game mode"
                  className="grid grid-cols-2 gap-2"
                >
                  {[
                    {
                      id: 'calibration',
                      label: 'Parallel Consensus',
                      sub: 'Private choices → Nash Top 3',
                      icon: Sparkles,
                    },
                    {
                      id: 'showdown',
                      label: 'Group Showdown',
                      sub: 'Live 8-film bracket vote',
                      icon: Trophy,
                    },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    const active = selectedMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedMode(mode.id)}
                        className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-tungsten bg-tungsten-soft'
                            : 'border-[#E5DFD4] bg-white/70 hover:border-stone-400 dark:border-[#2B2723] dark:bg-[#1A1816]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
                          <Icon size={14} className={active ? 'text-tungsten' : 'opacity-70'} aria-hidden="true" />
                          {mode.label}
                        </div>
                        <p className={`mt-0.5 text-[11px] ${mutedText}`}>{mode.sub}</p>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={start}
                  disabled={starting}
                  className={`${selectedMode === 'showdown' ? tungstenButton : primaryButton} w-full cursor-pointer`}
                >
                  {starting ? (
                    <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : selectedMode === 'showdown' ? (
                    <Trophy size={18} aria-hidden="true" />
                  ) : (
                    <Play size={18} aria-hidden="true" />
                  )}
                  {starting
                    ? 'Launching room…'
                    : selectedMode === 'showdown'
                      ? 'Launch Live Group Showdown'
                      : 'Start parallel calibration'}
                </button>
                <p className={`text-center text-xs ${mutedText}`}>
                  {selectedMode === 'showdown'
                    ? 'Everyone votes secretly on the same 8-film bracket matchups in real time.'
                    : `Each player gets ${room.filters?.totalRounds || room.totalRounds || 6} quick pairwise picks — no waiting for turns.`}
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
