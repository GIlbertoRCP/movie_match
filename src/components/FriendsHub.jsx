import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Link2,
  Loader2,
  Send,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import TopNav from './TopNav';
import GroupChemistryCard from './GroupChemistryCard';
import MatchBreakdown from './MatchBreakdown';
import ScreeningRoom from './ScreeningRoom';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { useGame, roomCodeFromUrl } from '../game/useGame';
import { fetchFriendsBlendApi } from '../api/authApi';
import { exportScreeningTicketPNG } from '../utils/exportTicket';
import { cinemaAudio } from '../utils/cinemaFx';
import { errorMessage } from '../game/errors';
import {
  inputClass,
  mutedText,
  primaryButton,
  quietButton,
  secondaryButton,
  tungstenButton,
} from './ui';

const NAME_MAX = 20;
const CODE_LENGTH = 4;
const BLEND_MOOD_IDS = [null, 'cozy', 'tense', 'mind-bending', 'laugh', 'prestige', 'late-night', 'international'];

const normalizeCode = (value) =>
  value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

const BLEND_RING_COLORS = ['#E59A4D', '#22D3EE', '#A855F7', '#10B981', '#EF4444', '#FACC15'];

// Kinetic interlocking cinema-gel orbital stage for the Multi-Friend Cinema Blend Studio.
function BlendFusionOrb({ youName, selectedFriends = [], blending = false, harmonyPct = null, reduced = false }) {
  const members = [
    { id: 'you', name: youName || 'You', color: BLEND_RING_COLORS[0] },
    ...selectedFriends.map((f, i) => ({
      id: f.id,
      name: f.name,
      color: BLEND_RING_COLORS[(i + 1) % BLEND_RING_COLORS.length],
    })),
  ];

  return (
    <div className="relative mx-auto flex h-36 w-full max-w-xs items-center justify-center select-none" aria-hidden="true">
      <svg viewBox="0 0 260 144" className="h-full w-full overflow-visible">
        <defs>
          <radialGradient id="blend-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E59A4D" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#E59A4D" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft central tungsten glow */}
        <circle cx="130" cy="72" r={blending ? 56 : 44} fill="url(#blend-core-glow)" />

        {/* Interlocking orbital aura rings for each participant */}
        {members.map((m, idx) => {
          const spread = members.length === 1 ? 0 : (idx - (members.length - 1) / 2) * 24;
          const cx = 130 + spread;
          return (
            <motion.g
              key={m.id}
              initial={reduced ? false : { opacity: 0, scale: 0.7 }}
              animate={{
                opacity: 1,
                scale: blending ? [1, 1.06, 1] : 1,
                rotate: !reduced && blending ? (idx % 2 === 0 ? 360 : -360) : 0,
              }}
              transition={
                blending
                  ? { duration: 1.6, repeat: Infinity, ease: 'linear' }
                  : { type: 'spring', stiffness: 260, damping: 24 }
              }
              style={{ originX: `${cx}px`, originY: '72px' }}
            >
              <circle
                cx={cx}
                cy="72"
                r="42"
                fill={m.color}
                fillOpacity="0.09"
                stroke={m.color}
                strokeOpacity="0.72"
                strokeWidth="1.4"
                strokeDasharray={idx === 0 ? undefined : '5 3'}
              />
            </motion.g>
          );
        })}

        {/* Central Fusion Core Badge */}
        <circle
          cx="130"
          cy="72"
          r="24"
          className="fill-[#FAF6EE] stroke-[#B86426] dark:fill-[#141210] dark:stroke-[#E59A4D]"
          strokeWidth="1.5"
        />
        <text
          x="130"
          y={harmonyPct != null ? '70' : '72'}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-stone-900 dark:fill-stone-50 font-serif text-[14px] font-semibold"
        >
          {harmonyPct != null ? `${harmonyPct}%` : members.length > 1 ? `${members.length}×` : '1×'}
        </text>
        {harmonyPct != null && (
          <text
            x="130"
            y="84"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-[#B86426] dark:fill-[#E59A4D] font-mono text-[7px] uppercase tracking-[0.14em]"
          >
            BLEND
          </text>
        )}
      </svg>
    </div>
  );
}

// Dedicated Friends & Cinema Blend Hub:
// Multi-friend 384D Taste Blender (Spotify Blend for cinema), live friend roster with compatibility %,
// instant Socket.io room invites, and live/48h async room creation.
export default function FriendsHub({
  meta,
  filters,
  region = 'US',
  soundEnabled = false,
  onToggleSound = null,
  onOpenCmdK = null,
  onOpenSettings = null,
  onNavigateTab, // ('vault' | 'calibrate' | 'friends') => void
  onCreateAsyncParty = null,
  onInviteFriendToNewRoom = null,
  onFetchDoubleFeature = null,
  savedMovies = [],
  savedIds = new Set(),
  onToggleSave = null,
  onRemoveSaved = null,
  diary = [],
  useDiaryPrior = true,
  onToggleDiaryPrior = null,
  onRateDiaryEntry = null,
  onRemoveDiaryEntry = null,
  onAddDiaryMovie = null,
  programmes = [],
  onClearProgrammes = null,
  onStartSavedList = null,
  onStartSavedBracket = null,
  onExportBackup = null,
  onImportBackup = null,
  seenCount = 0,
  onClearSeen = null,
  soloStarting = false,
}) {
  const {
    user,
    friendsData,
    setAuthModalOpen,
    refreshFriends,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
  } = useAuth();
  const { t } = useLanguage();
  const { createRoom, joinRoom, notice, savedName, connected } = useGame();
  const reduced = useReducedMotion();

  const [archiveOpen, setArchiveOpen] = useState(false);

  // Friend requests & invite link state
  const [addInput, setAddInput] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addStatus, setAddStatus] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState(null);

  // Cinema Blend Studio state
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [blendMode, setBlendMode] = useState('nash'); // 'nash' | 'egalitarian' | 'wildcard'
  const [blendMood, setBlendMood] = useState(null);
  const [blendBusy, setBlendBusy] = useState(false);
  const [blendError, setBlendError] = useState(null);
  const [blendResult, setBlendResult] = useState(null);

  // Live room & 48h Async Watch Party state
  const initialCode = roomCodeFromUrl();
  const [name, setName] = useState(user?.name || savedName || '');
  const [code, setCode] = useState(initialCode);
  const [partyTitle, setPartyTitle] = useState('');
  const [pending, setPending] = useState(null);
  const [roomError, setRoomError] = useState(null);

  const friends = useMemo(() => friendsData?.friends || [], [friendsData?.friends]);
  const incoming = friendsData?.incomingRequests || [];
  const archiveCount = savedMovies.length + diary.length + programmes.length;

  useEffect(() => {
    if (user) {
      refreshFriends().catch(() => {});
      if (!name && user.name) setName(user.name);
    }
  }, [user, refreshFriends, name]);

  // Keep selectedFriendIds clean if friends list changes
  useEffect(() => {
    const valid = new Set(friends.map((f) => f.id));
    setSelectedFriendIds((prev) => prev.filter((id) => valid.has(id)));
  }, [friends]);

  const toggleFriendInBlend = (friendId) => {
    cinemaAudio.shutterClick(820);
    setSelectedFriendIds((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : prev.length < 5
          ? [...prev, friendId]
          : prev
    );
  };

  const runBlend = useCallback(
    async ({ ids = selectedFriendIds, mode = blendMode, mood = blendMood } = {}) => {
      if (!user || ids.length === 0) return;
      setBlendBusy(true);
      setBlendError(null);
      try {
        cinemaAudio.cameraSwoop();
        const res = await fetchFriendsBlendApi({
          friendIds: ids,
          mode,
          moodPreset: mood,
          filters: { ...filters, region },
          k: 6,
        });
        setBlendResult(res);
      } catch (err) {
        setBlendError(err.message || 'Could not compute Cinema Blend.');
      } finally {
        setBlendBusy(false);
      }
    },
    [user, selectedFriendIds, blendMode, blendMood, filters, region]
  );

  const handleChangeBlendMode = (nextMode) => {
    setBlendMode(nextMode);
    if (blendResult && selectedFriendIds.length > 0) {
      runBlend({ ids: selectedFriendIds, mode: nextMode, mood: blendMood });
    }
  };

  const handleChangeBlendMood = (nextMood) => {
    setBlendMood(nextMood);
    if (blendResult && selectedFriendIds.length > 0) {
      runBlend({ ids: selectedFriendIds, mode: blendMode, mood: nextMood });
    }
  };

  const handleCopyInviteLink = async () => {
    if (!user?.handle) return;
    const url = `${window.location.origin}${window.location.pathname}?add=@${encodeURIComponent(user.handle)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleAddFriend = async (e) => {
    e.preventDefault();
    const cleaned = addInput.trim().replace(/^@+/, '');
    if (!cleaned || addBusy) return;
    setAddBusy(true);
    setAddStatus(null);
    try {
      const res = await sendFriendRequest({ handle: cleaned });
      setAddInput('');
      setAddStatus({ ok: true, text: t('friends.requestSent', { handle: res?.target?.handle || cleaned }) });
    } catch (err) {
      setAddStatus({ ok: false, text: err.message || 'Could not find user.' });
    } finally {
      setAddBusy(false);
    }
  };

  const trimmedName = name.trim();
  const nameValid = trimmedName.length > 0;
  const codeValid = code.length === CODE_LENGTH;

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!nameValid || pending) return;
    setPending('create');
    setRoomError(null);
    const reply = await createRoom(trimmedName, filters);
    setPending(null);
    if (!reply.ok) setRoomError(reply.error);
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    if (!nameValid || !codeValid || pending) return;
    setPending('join');
    setRoomError(null);
    const reply = await joinRoom(code, trimmedName);
    setPending(null);
    if (!reply.ok) setRoomError(reply.error);
  };

  const handleCreateAsync = async (e) => {
    e.preventDefault();
    if (!onCreateAsyncParty || pending) return;
    setPending('async');
    setRoomError(null);
    try {
      await onCreateAsyncParty({
        hostName: trimmedName || user?.name || 'Host',
        title: partyTitle.trim() || `${trimmedName || user?.name || 'Friday'}'s Movie Night`,
      });
    } catch (err) {
      setRoomError(err.message || 'bad_request');
    } finally {
      setPending(null);
    }
  };

  const selectedFriends = friends.filter((f) => selectedFriendIds.includes(f.id));
  const blendModes = [
    { id: 'nash', label: t('results.modeNash'), hint: t('results.modeNashHint') },
    { id: 'egalitarian', label: t('results.modeEgal'), hint: t('results.modeEgalHint') },
    { id: 'wildcard', label: t('results.modeWild'), hint: t('results.modeWildHint') },
  ];

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      <TopNav
        surface="app"
        activeTab={archiveOpen ? 'archive' : 'friends'}
        catalogCount={meta?.catalogCount || null}
        archiveCount={archiveCount}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenCmdK={onOpenCmdK}
        onOpenSettings={onOpenSettings}
        onSelectTab={(tab) => {
          if (tab === 'vault') onNavigateTab?.('vault');
          else if (tab === 'calibrate') onNavigateTab?.('calibrate');
          else if (tab === 'friends' || tab === 'party') setArchiveOpen(false);
          else if (tab === 'archive') setArchiveOpen(true);
        }}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-14 pt-6 sm:px-6 lg:px-8 space-y-7">
        {/* Editorial Friends & Cinema Blend Masthead */}
        <section className="flex flex-col gap-4 border-b border-[#E5DFD4] pb-5 lg:flex-row lg:items-end lg:justify-between dark:border-[#25221E]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
              {t('friends.kicker')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.85rem] leading-[1.06] tracking-[-0.02em] text-stone-900 dark:text-stone-50">
              {t('friends.title')} <span className="italic text-tungsten">{t('friends.titleAccent')}</span>
            </h1>
            <p className={`text-sm leading-relaxed ${mutedText}`}>{t('friends.subtitle')}</p>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#E5DFD4] bg-[#FAF6EE]/80 px-3 py-1.5 text-xs dark:border-[#2A2622] dark:bg-[#161412]">
                <span className={mutedText}>{t('friends.yourHandle')}:</span>
                <span className="font-mono font-medium text-stone-900 dark:text-stone-100">
                  @{user.handle}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD8CA] px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-[#B86426] dark:border-[#2B2723] dark:text-stone-200 dark:hover:border-[#E59A4D] transition-colors cursor-pointer"
              >
                {copiedLink ? <Check size={13} className="text-tungsten" /> : <Link2 size={13} className="text-tungsten" />}
                <span>{copiedLink ? t('friends.copiedInvite') : t('friends.copyInvite')}</span>
              </button>
            </div>
          )}
        </section>

        {/* Incoming Friend Requests Banner */}
        {user && incoming.length > 0 && (
          <section className="programme-card rounded-2xl p-4 space-y-3 border-l-2 border-l-[#E59A4D]">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              {t('friends.incomingTitle')} ({incoming.length})
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {incoming.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5DFD4] bg-[#FAF6EE]/70 px-3.5 py-2.5 dark:border-[#2A2622] dark:bg-[#141210]/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                      {req.name}
                    </p>
                    <p className={`truncate font-mono text-[11px] ${mutedText}`}>@{req.handle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => respondFriendRequest({ requesterId: req.id, accept: true })}
                      className={`${tungstenButton} py-1.5 px-3 text-xs cursor-pointer`}
                    >
                      {t('friends.accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => respondFriendRequest({ requesterId: req.id, accept: false })}
                      className={`${quietButton} py-1.5 px-2 text-xs cursor-pointer`}
                    >
                      {t('friends.decline')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Main 2-Column Friends & Cinema Blend Workspace */}
        <div className="grid gap-7 lg:grid-cols-[1.02fr_1.38fr] lg:items-start">
          {/* LEFT COLUMN: 01 · Cinema Circle + 03 · Watch Together Live / Async */}
          <div className="space-y-6">
            {/* 01 · YOUR CINEMA CIRCLE */}
            <section className="programme-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                  {t('friends.rosterTitle')}
                </h2>
                {user && (
                  <span className="font-mono text-[10px] text-stone-500 tabular-nums">
                    {friends.length}
                  </span>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl bg-[#EFE9DD] p-5 text-stone-900 ring-1 ring-[#DDD4C4] dark:bg-[#100E0C] dark:text-stone-100 dark:ring-white/10 space-y-3">
                  <h3 className="font-serif text-xl text-stone-900 dark:text-stone-50">{t('friends.guestTitle')}</h3>
                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">{t('friends.guestBody')}</p>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className={`${tungstenButton} py-2.5 px-4 text-xs cursor-pointer`}
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    {t('friends.guestCta')}
                  </button>
                </div>
              ) : (
                <>
                  {/* Add friend by @handle form */}
                  <form onSubmit={handleAddFriend} className="flex gap-2">
                    <input
                      type="text"
                      value={addInput}
                      onChange={(e) => setAddInput(e.target.value)}
                      placeholder={t('friends.addPlaceholder')}
                      className={`${inputClass} py-2 text-xs`}
                    />
                    <button
                      type="submit"
                      disabled={!addInput.trim() || addBusy}
                      className={`${secondaryButton} shrink-0 py-2 px-3.5 text-xs cursor-pointer`}
                    >
                      {addBusy ? (
                        <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />
                      ) : (
                        <UserPlus size={13} aria-hidden="true" />
                      )}
                      {t('friends.sendRequest')}
                    </button>
                  </form>

                  {addStatus && (
                    <p
                      className={`text-xs ${
                        addStatus.ok ? 'text-tungsten' : 'text-red-500 dark:text-red-400'
                      }`}
                    >
                      {addStatus.text}
                    </p>
                  )}

                  {/* Friends Roster List */}
                  {friends.length === 0 ? (
                    <p className={`py-6 text-center text-xs leading-relaxed ${mutedText}`}>
                      {t('friends.rosterEmpty')}
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {friends.map((friend) => {
                        const inBlend = selectedFriendIds.includes(friend.id);
                        return (
                          <li
                            key={friend.id}
                            className={`rounded-xl border p-3.5 transition-colors ${
                              inBlend
                                ? 'border-[#B86426] bg-tungsten-soft dark:border-[#E59A4D]'
                                : 'border-[#E5DFD4] bg-[#FAF6EE]/60 dark:border-[#26231F] dark:bg-[#141210]/70'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="relative shrink-0">
                                  {friend.avatarUrl ? (
                                    <img
                                      src={friend.avatarUrl}
                                      alt=""
                                      className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15"
                                    />
                                  ) : (
                                    <span className="grid h-9 w-9 place-items-center rounded-full bg-stone-900 font-serif text-base text-[#E59A4D] dark:bg-[#25221E]">
                                      {friend.name.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                  <span
                                    title={friend.online ? t('friends.online') : t('friends.offline')}
                                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#FAF6EE] dark:ring-[#141210] ${
                                      friend.online ? 'bg-emerald-500' : 'bg-stone-400'
                                    }`}
                                  />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                                    {friend.name}
                                  </p>
                                  <p className={`truncate font-mono text-[11px] ${mutedText}`}>
                                    @{friend.handle}
                                    {typeof friend.compatibilityPct === 'number'
                                      ? ` · ${t('friends.matchPct', { pct: friend.compatibilityPct })}`
                                      : ''}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeFriend(friend.id)}
                                aria-label={`Remove ${friend.name}`}
                                className="rounded-md p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                              >
                                <UserMinus size={13} />
                              </button>
                            </div>

                            {/* Compatibility meter + shared saved count */}
                            {typeof friend.compatibilityPct === 'number' && (
                              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                                <div
                                  className="h-full rounded-full bg-[#B86426] dark:bg-[#E59A4D]"
                                  style={{ width: `${friend.compatibilityPct}%` }}
                                />
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleFriendInBlend(friend.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                  inBlend
                                    ? 'bg-[#B86426] text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                                    : 'border border-[#DFD8CA] bg-transparent text-stone-800 hover:border-[#B86426] dark:border-[#2B2723] dark:text-stone-200 dark:hover:border-[#E59A4D]'
                                }`}
                              >
                                {inBlend ? <Check size={12} /> : <Sparkles size={12} />}
                                {inBlend ? t('friends.selectedForBlend') : t('friends.selectForBlend')}
                              </button>

                              {onInviteFriendToNewRoom && (
                                <button
                                  type="button"
                                  disabled={inviteBusyId === friend.id}
                                  onClick={async () => {
                                    setInviteBusyId(friend.id);
                                    try {
                                      await onInviteFriendToNewRoom(friend);
                                    } finally {
                                      setInviteBusyId(null);
                                    }
                                  }}
                                  className={`${quietButton} py-1 px-2 text-xs cursor-pointer`}
                                >
                                  {inviteBusyId === friend.id ? (
                                    <Loader2 size={12} className="animate-spin motion-reduce:animate-none" />
                                  ) : (
                                    <Send size={12} aria-hidden="true" />
                                  )}
                                  {t('friends.inviteLive')}
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>

            {/* 03 · WATCH TOGETHER LIVE ROOM OR 48H ASYNC LINK */}
            <section className="programme-card rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                  {t('friends.watchTogetherTitle')}
                </h2>
                <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
                  {t('friends.watchTogetherSub')}
                </p>
              </div>

              <div className="space-y-3">
                <form onSubmit={handleCreateRoom} className="space-y-2">
                  <label
                    htmlFor="friends-player-name"
                    className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                  >
                    {t('friends.yourName')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="friends-player-name"
                      type="text"
                      autoComplete="nickname"
                      maxLength={NAME_MAX}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t('friends.namePlaceholder')}
                      className={`${inputClass} py-2 text-sm`}
                    />
                    <button
                      type="submit"
                      disabled={!nameValid || Boolean(pending)}
                      className={`${primaryButton} shrink-0 py-2 px-3.5 text-xs cursor-pointer`}
                    >
                      {pending === 'create' ? (
                        <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Users size={14} aria-hidden="true" />
                      )}
                      {pending === 'create' ? t('friends.creating') : t('friends.createRoom')}
                    </button>
                  </div>
                </form>

                <form onSubmit={handleJoinRoom} className="space-y-2">
                  <label
                    htmlFor="friends-room-code"
                    className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                  >
                    {t('friends.joinCode')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="friends-room-code"
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      value={code}
                      onChange={(e) => setCode(normalizeCode(e.target.value))}
                      placeholder="CODE"
                      className={`${inputClass} py-2 min-w-0 text-center font-mono tracking-[0.36em] uppercase`}
                    />
                    <button
                      type="submit"
                      disabled={!nameValid || !codeValid || Boolean(pending)}
                      className={`${secondaryButton} shrink-0 py-2 px-3.5 text-xs cursor-pointer`}
                    >
                      {pending === 'join' ? t('friends.joining') : t('friends.joinBtn')}
                      {pending !== 'join' && <ArrowRight size={14} aria-hidden="true" />}
                    </button>
                  </div>
                </form>

                {!connected && <p className={`text-xs ${mutedText}`}>{t('friends.connecting')}</p>}
                {(roomError || notice) && (
                  <p role="status" className="text-xs text-stone-700 dark:text-stone-300">
                    {errorMessage(roomError || notice)}
                  </p>
                )}

                {onCreateAsyncParty && (
                  <form onSubmit={handleCreateAsync} className="ticket-tear pt-4 space-y-2.5">
                    <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-tungsten">
                      <CalendarClock size={12} aria-hidden="true" />
                      {t('friends.asyncTitle')}
                    </p>
                    <p className={`text-xs ${mutedText}`}>{t('friends.asyncSub')}</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={partyTitle}
                        maxLength={48}
                        onChange={(e) => setPartyTitle(e.target.value)}
                        placeholder={t('friends.asyncPlaceholder')}
                        className={`${inputClass} py-2 text-xs`}
                      />
                      <button
                        type="submit"
                        disabled={Boolean(pending)}
                        className={`${tungstenButton} shrink-0 py-2 px-3.5 text-xs cursor-pointer`}
                      >
                        {pending === 'async' ? (
                          <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />
                        ) : (
                          <CalendarClock size={13} aria-hidden="true" />
                        )}
                        {t('friends.asyncBtn')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: 02 · CINEMA BLEND STUDIO (Interactive Multi-Friend Taste Blender) */}
          <div className="space-y-6">
            <section className="relative overflow-hidden rounded-3xl bg-[#EFE9DD] text-stone-900 ring-1 ring-[#DDD4C4] shadow-lg dark:bg-[#100E0C] dark:text-stone-100 dark:ring-white/10 dark:shadow-2xl transition-colors">
              {/* Ambient warm radial projector blend glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 55% at 50% 0%, rgba(229, 154, 77, 0.22) 0%, transparent 70%)',
                }}
              />

              <div className="relative z-10 border-b border-[#DFD7C8] px-5 py-4 dark:border-white/10">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B86426] dark:text-[#E59A4D]">
                  {t('friends.blendTitle')}
                </p>
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">{t('friends.blendSub')}</p>
              </div>

              <div className="relative z-10 p-5 sm:p-6 space-y-5">
                {/* Visual Blend Fusion Stage: Animated Interlocking Orbital Aura + Participant Chips */}
                <div className="rounded-2xl border border-[#DFD7C8] bg-white/65 px-4 py-4 dark:border-white/10 dark:bg-black/35 space-y-3">
                  <BlendFusionOrb
                    youName={user?.name}
                    selectedFriends={selectedFriends}
                    blending={blendBusy}
                    harmonyPct={blendResult?.chemistry?.overallHarmonyPct ?? null}
                    reduced={Boolean(reduced)}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {/* You chip */}
                    <div className="flex items-center gap-2 rounded-full border border-[#B86426]/60 bg-tungsten-soft px-3 py-1.5 text-xs font-medium text-stone-900 dark:border-[#E59A4D]/60 dark:text-stone-50">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-[#B86426] font-serif text-[11px] text-stone-50 dark:bg-[#E59A4D] dark:text-[#11100E]">
                        {(user?.name || 'Y').charAt(0).toUpperCase()}
                      </span>
                      <span>{user?.name || 'You'}</span>
                    </div>

                    {selectedFriends.length > 0 ? (
                      selectedFriends.map((f) => (
                        <React.Fragment key={f.id}>
                          <span className="font-serif italic text-sm text-[#B86426] dark:text-[#E59A4D]" aria-hidden="true">
                            +
                          </span>
                          <motion.button
                            type="button"
                            initial={reduced ? false : { scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            onClick={() => toggleFriendInBlend(f.id)}
                            className="inline-flex items-center gap-2 rounded-full border border-[#D8CFC0] bg-white/90 px-3 py-1.5 text-xs font-medium text-stone-900 hover:border-red-500/60 dark:border-white/20 dark:bg-white/8 dark:text-stone-100 dark:hover:border-red-400/60 cursor-pointer"
                          >
                            <span className="grid h-5 w-5 place-items-center rounded-full bg-stone-900 font-serif text-[11px] text-[#E59A4D] dark:bg-stone-800">
                              {f.name.charAt(0).toUpperCase()}
                            </span>
                            <span>{f.name}</span>
                            <X size={11} className="opacity-65" />
                          </motion.button>
                        </React.Fragment>
                      ))
                    ) : (
                      <span className="text-xs text-stone-500 dark:text-stone-400 italic">
                        + {t('friends.blendBtnSelect')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Optional Blend Mood Gel Selector */}
                <div className="space-y-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
                    {t('friends.blendMoodLabel')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BLEND_MOOD_IDS.map((mId) => {
                      const active = blendMood === mId;
                      const label = mId ? t(`moods.${mId}`) : t('moods.open');
                      return (
                        <button
                          key={mId ?? 'open'}
                          type="button"
                          onClick={() => handleChangeBlendMood(mId)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[#B86426] bg-[#B86426] text-stone-50 dark:border-[#E59A4D] dark:bg-[#E59A4D] dark:text-[#11100E]'
                              : 'border-[#DFD7C8] bg-white/65 text-stone-700 hover:border-stone-400 hover:text-stone-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-stone-300 dark:hover:border-white/25 dark:hover:text-stone-50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fairness Consensus Mode Toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-[#DFD7C8] pt-4 dark:border-white/10">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
                      {t('friends.blendModeLabel')}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-300">
                      {blendModes.find((m) => m.id === blendMode)?.hint}
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white/75 p-1 border border-[#DFD7C8] dark:bg-white/[0.06] dark:border-white/10 shrink-0">
                    {blendModes.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleChangeBlendMode(m.id)}
                        className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          blendMode === m.id
                            ? 'bg-[#B86426] text-stone-50 dark:bg-[#E59A4D] dark:text-[#11100E]'
                            : 'text-stone-700 hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Launch Blend CTA */}
                <button
                  type="button"
                  disabled={!user || selectedFriendIds.length === 0 || blendBusy}
                  onClick={() => runBlend()}
                  className={`${tungstenButton} w-full py-3 text-sm cursor-pointer disabled:opacity-45`}
                >
                  {blendBusy ? (
                    <Loader2 size={16} className="animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Sparkles size={16} aria-hidden="true" />
                  )}
                  <span>
                    {blendBusy
                      ? t('friends.blending')
                      : selectedFriendIds.length === 0
                        ? t('friends.blendBtnSelect')
                        : t('friends.blendBtn', { count: selectedFriendIds.length + 1 })}
                  </span>
                  {!blendBusy && selectedFriendIds.length > 0 && <ArrowRight size={15} aria-hidden="true" />}
                </button>

                {blendError && <p className="text-center text-xs text-red-400">{blendError}</p>}
              </div>
            </section>

            {/* LIVE BLEND RESULTS OUTPUT */}
            <AnimatePresence>
              {blendResult && (
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-5"
                >
                  {blendResult.missingTasteNames?.length > 0 && (
                    <p className={`text-xs text-center ${mutedText}`}>
                      {t('friends.blendMissingNote', {
                        names: blendResult.missingTasteNames.join(', '),
                      })}
                    </p>
                  )}

                  {blendResult.chemistry && <GroupChemistryCard chemistry={blendResult.chemistry} />}

                  {/* Shared Saved Watchlist Movies across Blend Participants */}
                  {blendResult.sharedSaved?.length > 0 && (
                    <section className="programme-card rounded-2xl p-4 space-y-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                        {t('friends.blendSharedWatchlist')}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {blendResult.sharedSaved.map((entry) => (
                          <div
                            key={entry.movie.id}
                            className="flex items-center gap-2.5 rounded-xl border border-[#E5DFD4] bg-[#FAF6EE]/70 p-2 dark:border-[#26231F] dark:bg-[#141210]/70"
                          >
                            {entry.movie.posterUrl && (
                              <img
                                src={entry.movie.posterUrl}
                                alt=""
                                className="h-12 w-8 shrink-0 rounded-xs object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-stone-900 dark:text-stone-100">
                                {entry.movie.title}
                              </p>
                              <p className={`truncate text-[10px] ${mutedText}`}>
                                {entry.by.join(' + ')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <MatchBreakdown
                    recommendations={blendResult.recommendations}
                    savedIds={savedIds}
                    region={region}
                    onToggleSave={onToggleSave}
                    onFetchDoubleFeature={onFetchDoubleFeature}
                    onExportTicket={() =>
                      exportScreeningTicketPNG({
                        eyebrow: `CINEMA BLEND · ${blendResult.participants
                          .map((p) => p.name.toUpperCase())
                          .join(' × ')}`,
                        recommendations: blendResult.recommendations,
                        chemistry: blendResult.chemistry,
                        isMultiplayer: true,
                      })
                    }
                    isMultiplayer
                    you={user?.id}
                    isHost
                    consensusMode={blendMode}
                    onChangeConsensusMode={handleChangeBlendMode}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        {t('desk.tmdbFooter')}
      </footer>

      <AnimatePresence>
        {archiveOpen && (
          <ScreeningRoom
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
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
            busy={soloStarting}
            onClose={() => setArchiveOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
