import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  LogOut,
  Pencil,
  Search,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/auth';
import GroupChemistryCard from './GroupChemistryCard';
import { inputClass, quietButton, secondaryButton, tagChip, tungstenButton, tungstenChip, mutedText } from './ui';

function friendLinkFor(handle) {
  const url = new URL(window.location.href);
  url.search = `?add=@${encodeURIComponent(handle)}`;
  url.hash = '';
  return url.toString();
}

// Friends Graph, Editable @handle, Shared Watchlist Overlap, Instant 2-Player Overlap,
// and 1-Click Live Watch Party Invites inside the Screening Room.
export default function FriendsHub({
  onInviteFriendToNewRoom,
  onStartSharedWatchlist,
  onStartSharedBracket,
  onQuickOverlapResults,
  onCloseDrawer,
}) {
  const {
    user,
    friendsData,
    setAuthModalOpen,
    signOut,
    syncProfile,
    refreshFriends,
    searchUsers,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    fetchFriendQuickOverlap,
  } = useAuth();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleInput, setHandleInput] = useState(user?.handle || '');
  const [expandedFriendId, setExpandedFriendId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (user) refreshFriends();
  }, [user, refreshFriends]);

  useEffect(() => {
    setHandleInput(user?.handle || '');
  }, [user?.handle]);

  useEffect(() => {
    const q = query.trim();
    if (!user || q.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let active = true;
    setSearching(true);
    const id = setTimeout(() => {
      searchUsers(q)
        .then((res) => {
          if (active) setResults(Array.isArray(res.results) ? res.results : []);
        })
        .catch(() => {
          if (active) setResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [query, user, searchUsers]);

  if (!user) {
    return (
      <div className="py-10 text-center space-y-4">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-tungsten-soft border border-tungsten text-tungsten">
          <Users size={22} aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h3 className="font-serif text-2xl text-stone-900 dark:text-stone-50">
            Sign in to add friends &amp; sync across devices
          </h3>
          <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
            Compare 6-axis Taste Fingerprints, see films in both your Saved Lists, and send 1-click live Watch Party invites — no room codes needed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className={`${tungstenButton} px-5 py-2.5 text-sm cursor-pointer`}
        >
          <UserPlus size={15} aria-hidden="true" />
          Sign in with Google
        </button>
      </div>
    );
  }

  async function handleSaveHandle(e) {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await syncProfile({ handle: handleInput });
      setEditingHandle(false);
      setStatusMsg('Handle updated.');
    } catch (err) {
      setStatusMsg(err.message || 'Could not update handle.');
    }
  }

  async function handleCopyMyLink() {
    try {
      await navigator.clipboard.writeText(friendLinkFor(user.handle));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleSendRequest(payload) {
    setStatusMsg(null);
    try {
      const res = await sendFriendRequest(payload);
      setQuery('');
      setResults([]);
      setStatusMsg(
        res.status === 'accepted'
          ? `You and ${res.target.name} are now friends!`
          : `Friend request sent to @${res.target.handle}.`
      );
    } catch (err) {
      setStatusMsg(err.message || 'Could not send request.');
    }
  }

  async function handleQuickOverlap(friend) {
    setBusyId(friend.id);
    setStatusMsg(null);
    try {
      const res = await fetchFriendQuickOverlap(friend.id);
      onCloseDrawer?.();
      onQuickOverlapResults?.(res);
    } catch (err) {
      setStatusMsg(err.message || 'Both friends need at least one saved or calibrated film.');
    } finally {
      setBusyId(null);
    }
  }

  const { friends = [], incomingRequests = [], outgoingRequests = [] } = friendsData || {};

  return (
    <div className="space-y-5">
      {/* Signed-In Identity Card + Editable @handle + Friend Link */}
      <div className="rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-4 dark:border-[#2A2622] dark:bg-[#141210] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover ring-1 ring-tungsten" />
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tungsten-soft border border-tungsten font-serif text-lg text-tungsten">
                {user.name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-medium text-stone-900 dark:text-stone-100">{user.name}</p>
              {editingHandle ? (
                <form onSubmit={handleSaveHandle} className="mt-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    className="w-32 rounded-lg border border-stone-300 bg-white px-2 py-0.5 font-mono text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                  <button type="submit" className="text-xs font-medium text-tungsten cursor-pointer">
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingHandle(false)}
                    className="text-xs text-stone-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs text-tungsten">@{user.handle}</span>
                  <button
                    type="button"
                    onClick={() => setEditingHandle(true)}
                    aria-label="Edit handle"
                    className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                  >
                    <Pencil size={11} />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyMyLink}
              className={`${secondaryButton} px-3 py-1.5 text-xs cursor-pointer`}
            >
              {copiedLink ? <Check size={12} /> : <Copy size={12} />}
              {copiedLink ? 'Copied' : 'Friend link'}
            </button>
            <button
              type="button"
              onClick={signOut}
              className={`${quietButton} px-2.5 py-1.5 text-xs cursor-pointer`}
              title="Sign out"
            >
              <LogOut size={13} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </div>

      {/* Add Friend by @handle Search */}
      <div className="space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) handleSendRequest({ handle: query.trim() });
          }}
          className="relative flex gap-2"
        >
          <div className="relative flex-1">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Add friend by @handle or search name…"
              aria-label="Add friend by handle"
              className={`${inputClass} pl-8 py-2 text-xs`}
            />
            {searching && (
              <Loader2 size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-stone-400" />
            )}
          </div>
          <button
            type="submit"
            disabled={!query.trim()}
            className={`${tungstenButton} shrink-0 px-3.5 py-2 text-xs cursor-pointer`}
          >
            <UserPlus size={13} aria-hidden="true" />
            Add
          </button>
        </form>

        {results.length > 0 && (
          <ul className="rounded-xl border border-[#EAE4D9] bg-[#FBF9F5] divide-y divide-[#EAE4D9] dark:border-[#2A2622] dark:bg-[#141210] dark:divide-[#2A2622]">
            {results.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate font-medium text-stone-900 dark:text-stone-100">{u.name}</span>
                  <span className="font-mono text-tungsten">@{u.handle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSendRequest({ userId: u.id })}
                  className={`${secondaryButton} px-2.5 py-1 text-[11px] cursor-pointer`}
                >
                  Send request
                </button>
              </li>
            ))}
          </ul>
        )}

        {statusMsg && (
          <p role="status" className="text-xs text-tungsten">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tungsten">
            Incoming Requests ({incomingRequests.length})
          </p>
          <ul className="space-y-1.5">
            {incomingRequests.map((req) => (
              <li
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-tungsten bg-tungsten-soft px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-stone-900 dark:text-stone-100">{req.name}</span>{' '}
                  <span className="font-mono text-tungsten">@{req.handle}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => respondFriendRequest({ requesterId: req.id, accept: true })}
                    className={`${tungstenButton} px-3 py-1 text-[11px] cursor-pointer`}
                  >
                    <Check size={12} /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => respondFriendRequest({ requesterId: req.id, accept: false })}
                    className={`${quietButton} px-2 py-1 text-[11px] cursor-pointer`}
                  >
                    <X size={12} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Friends List with Live Presence, Taste Match %, Shared Watchlist & 1-Click Actions */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${mutedText}`}>
            Friends ({friends.length})
          </p>
          {outgoingRequests.length > 0 && (
            <span className={`text-[11px] ${mutedText}`}>
              {outgoingRequests.length} pending sent
            </span>
          )}
        </div>

        {friends.length === 0 ? (
          <div className="py-6 text-center space-y-1">
            <p className="font-serif text-lg text-stone-900 dark:text-stone-100">No friends added yet</p>
            <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
              Search by <code className="font-mono">@handle</code> above or share your Friend Link to compare Taste Fingerprints and invite in 1 click.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {friends.map((f) => {
              const expanded = expandedFriendId === f.id;
              const sharedCount = f.sharedSavedMovies?.length || 0;
              return (
                <article
                  key={f.id}
                  className="rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-3.5 dark:border-[#2A2622] dark:bg-[#141210] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedFriendId(expanded ? null : f.id)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <div className="relative shrink-0">
                        {f.avatarUrl ? (
                          <img src={f.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                        ) : (
                          <span className="grid h-10 w-10 place-items-center rounded-full bg-stone-200 font-serif text-base text-stone-800 dark:bg-stone-800 dark:text-stone-100">
                            {f.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span
                          title={f.online ? 'Online now' : 'Offline'}
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[#FBF9F5] dark:ring-[#141210] ${
                            f.online ? 'bg-emerald-500' : 'bg-stone-400 dark:bg-stone-600'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                            {f.name}
                          </span>
                          <span className={`font-mono text-[11px] ${mutedText}`}>@{f.handle}</span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {f.compatibilityPct != null && (
                            <span className={tungstenChip}>{f.compatibilityPct}% Taste Match</span>
                          )}
                          {sharedCount > 0 && (
                            <span className={tagChip}>{sharedCount} shared saved</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onInviteFriendToNewRoom && (
                        <button
                          type="button"
                          onClick={() => {
                            onCloseDrawer?.();
                            onInviteFriendToNewRoom(f);
                          }}
                          className={`${tungstenButton} px-3 py-1.5 text-xs cursor-pointer`}
                        >
                          <Send size={12} aria-hidden="true" />
                          Watch Party
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === f.id}
                        onClick={() => handleQuickOverlap(f)}
                        className={`${secondaryButton} px-3 py-1.5 text-xs cursor-pointer`}
                        title="Instant zero-round picks from both your saved taste profiles"
                      >
                        {busyId === f.id ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Sparkles size={12} />
                        )}
                        Instant Match
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFriend(f.id)}
                        aria-label={`Remove ${f.name}`}
                        className={`${quietButton} px-2 cursor-pointer`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Taste Radar Comparison & Shared Saved Movies */}
                  {expanded && (
                    <div className="border-t border-[#EAE4D9] pt-3 space-y-3 dark:border-[#2A2622]">
                      {user.fingerprint && f.fingerprint && (
                        <GroupChemistryCard
                          chemistry={{
                            avgAlignmentPct: f.compatibilityPct ?? 75,
                            playerFingerprints: [
                              { playerId: user.id, name: user.name, color: '#E59A4D', fingerprint: user.fingerprint },
                              { playerId: f.id, name: f.name, color: '#5CC8E6', fingerprint: f.fingerprint },
                            ],
                            consensusFingerprint: user.fingerprint,
                            soulmates: null,
                            wildcard: null,
                          }}
                        />
                      )}

                      {sharedCount > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className={`text-xs font-medium ${mutedText}`}>
                              In both your Saved Lists ({sharedCount}):
                            </p>
                            <div className="flex gap-1.5">
                              {sharedCount >= 2 && onStartSharedWatchlist && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onCloseDrawer?.();
                                    onStartSharedWatchlist(f.sharedSavedMovies.map((m) => m.id));
                                  }}
                                  className={`${secondaryButton} px-2.5 py-1 text-[11px] cursor-pointer`}
                                >
                                  Calibrate overlap
                                </button>
                              )}
                              {sharedCount >= 4 && onStartSharedBracket && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onCloseDrawer?.();
                                    onStartSharedBracket(f.sharedSavedMovies.map((m) => m.id));
                                  }}
                                  className={`${tungstenButton} px-2.5 py-1 text-[11px] cursor-pointer`}
                                >
                                  <Trophy size={11} /> Showdown
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {f.sharedSavedMovies.slice(0, 8).map((m) => (
                              <span key={m.id} className={tagChip}>
                                {m.title}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
