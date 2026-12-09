import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  Heart,
  History,
  Meh,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { searchCatalog } from '../api/soloApi';
import { useAuth } from '../context/auth';
import TasteFingerprint from './TasteFingerprint';
import FriendsHub from './FriendsHub';
import { quietButton, secondaryButton, tagChip, tungstenButton, mutedText } from './ui';

const RATINGS = [
  { id: 'loved', label: 'Loved', icon: Heart },
  { id: 'liked', label: 'Liked', icon: ThumbsUp },
  { id: 'meh', label: 'Meh', icon: Meh },
];

function formatShortDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

// Persistent zero-login Personal Screening Room: Saved List, Watch Diary (with taste-prior toggle),
// Past Programmes archive (with mini Taste Fingerprint SVGs), and JSON backup/restore.
export default function ScreeningRoom({
  initialTab = null,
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
  onInviteFriendToNewRoom = null,
  onQuickOverlapResults = null,
  onExportBackup,
  onImportBackup,
  busy = false,
  onClose,
}) {
  const { user, friendsData } = useAuth();
  const [tab, setTab] = useState(
    initialTab || (savedMovies.length > 0 ? 'saved' : diary.length > 0 ? 'diary' : 'friends')
  );
  const [copiedSaved, setCopiedSaved] = useState(false);
  const [logQuery, setLogQuery] = useState('');
  const [logResults, setLogResults] = useState([]);
  const [importNotice, setImportNotice] = useState(null);
  const importRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const q = logQuery.trim();
    if (q.length < 2) {
      setLogResults([]);
      return undefined;
    }
    let active = true;
    const id = setTimeout(() => {
      searchCatalog(q, 5)
        .then((res) => {
          if (active) setLogResults(Array.isArray(res.results) ? res.results : []);
        })
        .catch(() => {
          if (active) setLogResults([]);
        });
    }, 160);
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
      // ignore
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
        setImportNotice('Screening Room backup restored.');
        setTimeout(() => setImportNotice(null), 2500);
      } catch {
        setImportNotice('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  const friendsCount = (friendsData?.friends?.length || 0) + (friendsData?.incomingRequests?.length || 0);
  const tabs = [
    { id: 'saved', label: 'Saved', count: savedMovies.length, icon: Bookmark },
    { id: 'diary', label: 'Watch Diary', count: diary.length, icon: BookOpen },
    { id: 'programmes', label: 'Programmes', count: programmes.length, icon: History },
    { id: 'friends', label: 'Friends', count: friendsCount, icon: Users },
  ];

  const lovedCount = diary.filter((d) => d.rating === 'loved').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="screening-room-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-3 sm:p-5 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[#EAE4D9] dark:border-[#2A2622]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              {user ? `Cloud Synced · @${user.handle}` : 'Personal Archive · Stored Locally'}
            </p>
            <h2
              id="screening-room-title"
              className="mt-0.5 font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50"
            >
              Your Screening Room
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Screening Room"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-200/80 text-stone-800 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="Screening Room sections"
          className="flex items-center gap-1.5 px-6 pt-3 pb-2 border-b border-[#EAE4D9]/70 dark:border-[#2A2622]/70"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-stone-900 text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                    : 'text-stone-600 hover:bg-[#EFEAE0] hover:text-stone-900 dark:text-stone-400 dark:hover:bg-[#25221E] dark:hover:text-stone-100'
                }`}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{t.label}</span>
                <span className="font-serif tabular-nums opacity-80">({t.count})</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* SAVED LIST */}
          {tab === 'saved' && (
            <>
              {savedMovies.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="font-serif text-xl text-stone-900 dark:text-stone-50">
                    Nothing saved yet
                  </p>
                  <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
                    Save recommendations from any calibration or Showdown to build your tonight-ready queue.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleCopySaved}
                      className={`${quietButton} text-xs cursor-pointer`}
                    >
                      {copiedSaved ? <Check size={13} /> : <Copy size={13} />}
                      {copiedSaved ? 'Copied list' : 'Copy titles'}
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      {savedMovies.length >= 2 && onStartSavedList && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            onClose();
                            onStartSavedList(savedMovies.map((m) => m.id));
                          }}
                          className={`${secondaryButton} px-3.5 py-1.5 text-xs cursor-pointer`}
                        >
                          <Sparkles size={13} />
                          Calibrate saved ({savedMovies.length})
                        </button>
                      )}
                      {savedMovies.length >= 4 && onStartSavedBracket && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            onClose();
                            onStartSavedBracket(savedMovies.map((m) => m.id));
                          }}
                          className={`${tungstenButton} px-3.5 py-1.5 text-xs cursor-pointer`}
                        >
                          <Trophy size={13} />
                          Showdown bracket
                        </button>
                      )}
                    </div>
                  </div>

                  <ul className="divide-y divide-[#EAE4D9] dark:divide-[#2A2622]">
                    {savedMovies.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div className="flex items-center gap-3 min-w-0">
                          {m.posterUrl && (
                            <img
                              src={m.posterUrl}
                              alt=""
                              className="h-11 w-7.5 shrink-0 rounded object-cover bg-stone-200 dark:bg-stone-800"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                              {m.title}
                            </p>
                            <p className={`text-xs tabular-nums ${mutedText}`}>
                              {m.year ?? '—'}
                              {m.runtime ? ` · ${m.runtime}m` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved(m.id)}
                          aria-label={`Remove ${m.title}`}
                          className={`${quietButton} cursor-pointer`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}

          {/* WATCH DIARY */}
          {tab === 'diary' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-3.5 dark:border-[#2A2622] dark:bg-[#141210]">
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDiaryPrior}
                    onChange={(e) => onToggleDiaryPrior?.(e.target.checked)}
                    className="mt-0.5 accent-[#B86426] dark:accent-[#E59A4D] cursor-pointer"
                  />
                  <span>
                    <strong className="font-medium text-stone-900 dark:text-stone-100">
                      Use Loved films as a gentle taste prior
                    </strong>
                    <span className={`block mt-0.5 ${mutedText}`}>
                      {lovedCount > 0
                        ? `Nudges new calibrations slightly toward your ${lovedCount} loved ${lovedCount === 1 ? 'film' : 'films'}.`
                        : 'Rate films you loved below to subtly personalize future calibrations.'}
                    </span>
                  </span>
                </label>
                {seenCount > 0 && onClearSeen && (
                  <button
                    type="button"
                    onClick={onClearSeen}
                    className={`${quietButton} shrink-0 text-xs cursor-pointer`}
                  >
                    Reset {seenCount} seen
                  </button>
                )}
              </div>

              {/* Quick Log a Film into Diary */}
              {onAddDiaryMovie && (
                <div className="relative">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
                  />
                  <input
                    type="text"
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    placeholder="Log a film you’ve seen to your diary…"
                    aria-label="Log a film to Watch Diary"
                    className="w-full rounded-xl border border-[#DFD8CA] bg-[#FBF9F5] pl-8 pr-3 py-2 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B86426] dark:border-[#2C2824] dark:bg-[#141210] dark:text-stone-100"
                  />
                  {logResults.length > 0 && (
                    <ul className="programme-card absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl py-1 shadow-xl">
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
                            <div className="flex items-center gap-2 min-w-0">
                              {m.posterUrl && (
                                <img
                                  src={m.posterUrl}
                                  alt=""
                                  className="h-7 w-5 shrink-0 rounded-xs object-cover"
                                />
                              )}
                              <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                                {m.title} {m.year ? `(${m.year})` : ''}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] text-tungsten shrink-0">
                              <Plus size={12} /> Log Loved
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {diary.length === 0 ? (
                <div className="py-8 text-center space-y-1.5">
                  <p className="font-serif text-xl text-stone-900 dark:text-stone-50">
                    Your Watch Diary is empty
                  </p>
                  <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
                    Mark any film &ldquo;Seen&rdquo; on results—or search above—to record your reaction and keep it out of future suggestions.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#EAE4D9] dark:divide-[#2A2622]">
                  {diary.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {entry.posterUrl && (
                          <img
                            src={entry.posterUrl}
                            alt=""
                            className="h-11 w-7.5 shrink-0 rounded object-cover bg-stone-200 dark:bg-stone-800"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                            {entry.title}
                          </p>
                          <p className={`text-xs tabular-nums ${mutedText}`}>
                            {entry.year ?? '—'}
                            {entry.watchedAt ? ` · Logged ${formatShortDate(entry.watchedAt)}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {RATINGS.map((r) => {
                          const Icon = r.icon;
                          const active = entry.rating === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onRateDiaryEntry?.(entry.id, r.id)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-tungsten-soft border border-tungsten text-tungsten'
                                  : 'text-stone-500 hover:bg-stone-200/70 dark:text-stone-400 dark:hover:bg-stone-800'
                              }`}
                            >
                              <Icon size={11} aria-hidden="true" />
                              <span className="hidden sm:inline">{r.label}</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => onRemoveDiaryEntry?.(entry.id)}
                          aria-label={`Remove ${entry.title} from diary`}
                          className={`${quietButton} px-2 cursor-pointer`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {/* PAST PROGRAMMES */}
          {tab === 'programmes' && (
            <>
              {programmes.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="font-serif text-xl text-stone-900 dark:text-stone-50">
                    No past programmes yet
                  </p>
                  <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
                    Every completed calibration or Cinema Showdown is archived here alongside its Taste Fingerprint stamp.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onClearProgrammes}
                      className={`${quietButton} text-xs cursor-pointer`}
                    >
                      Clear archive
                    </button>
                  </div>
                  {programmes.map((prog) => (
                    <article
                      key={prog.id}
                      className="rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-3.5 dark:border-[#2A2622] dark:bg-[#141210] flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className={tagChip}>
                            {prog.mode === 'bracket'
                              ? 'Showdown Champion'
                              : `${prog.rounds || 6}-Round Programme`}
                          </span>
                          <span className={mutedText}>{formatShortDate(prog.date)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {(prog.picks || []).slice(0, 3).map((pick, i) => (
                            <div key={pick.id} className="flex items-center gap-2 min-w-0">
                              {pick.posterUrl && (
                                <img
                                  src={pick.posterUrl}
                                  alt=""
                                  className="h-10 w-7 shrink-0 rounded-xs object-cover"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="truncate max-w-[130px] text-xs font-medium text-stone-900 dark:text-stone-100">
                                  {i + 1}. {pick.title}
                                </p>
                                <p className={`text-[10px] tabular-nums ${mutedText}`}>
                                  {pick.year ?? '—'}
                                  {pick.matchPct ? ` · ${pick.matchPct}%` : ''}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      {prog.fingerprint?.length === 6 && (
                        <div className="shrink-0">
                          <TasteFingerprint axes={prog.fingerprint} variant="mini" />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          {/* FRIENDS & CHEMISTRY HUB */}
          {tab === 'friends' && (
            <FriendsHub
              onInviteFriendToNewRoom={onInviteFriendToNewRoom}
              onStartSharedWatchlist={onStartSavedList}
              onStartSharedBracket={onStartSavedBracket}
              onQuickOverlapResults={onQuickOverlapResults}
              onCloseDrawer={onClose}
            />
          )}
        </div>

        {/* Footer: Portable JSON Backup / Restore */}
        <div className="ticket-tear flex flex-wrap items-center justify-between gap-2 bg-[#FAF6EE]/80 px-6 py-3.5 text-xs dark:bg-[#141210]/90">
          <span className={mutedText}>
            {importNotice || 'Zero-login privacy: all lists stay in your browser.'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportBackup}
              className={`${quietButton} text-xs cursor-pointer`}
            >
              <Download size={13} aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className={`${quietButton} text-xs cursor-pointer`}
            >
              <Upload size={13} aria-hidden="true" />
              Import
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
