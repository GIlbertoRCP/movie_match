import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { ArrowLeft, RotateCcw, Users, WifiOff } from 'lucide-react';
import { useGame, roomCodeFromUrl, tvCodeFromUrl, partyCodeFromUrl } from '../../game/useGame';
import { useAuth, addHandleFromUrl } from '../../context/auth';
import { useLanguage } from '../../context/language';
import { useTheme } from '../../context/theme';
import { useVisualViewport } from '../../game/useVisualViewport';
import {
  createAsyncParty,
  extendSoloSession,
  fetchCatalogVault,
  fetchDoubleFeature,
  fetchPoolCount,
  fetchProviders,
  fetchShowcase,
  fetchSimilarMovies,
  readDiary,
  readPreferredProviders,
  readProgrammes,
  readRegion,
  readSavedMovies,
  readSeenIds,
  readUseDiaryPrior,
  startBracket,
  startSoloCalibration,
  steerSoloVector,
  submitSoloAction,
  submitSoloVote,
  undoSoloVote,
  writeDiary,
  writePreferredProviders,
  writeProgrammes,
  writeRegion,
  writeSavedMovies,
  writeSeenIds,
  writeUseDiaryPrior,
} from '../../api/soloApi';
import HomeScreen from '../HomeScreen';
import PairwiseRound from '../PairwiseRound';
import MatchBreakdown from '../MatchBreakdown';
import ProjectorReveal from '../ProjectorReveal';
import CinemaLanding from '../CinemaLanding';
import InviteToast from '../InviteToast';
import GroupChemistryCard from '../GroupChemistryCard';
import ThemeToggle from '../ThemeToggle';
import { cinemaAudio } from '../../utils/cinemaFx';
import { exportScreeningTicketPNG } from '../../utils/exportTicket';
import { primaryButton, secondaryButton, quietButton, tagChip, mutedText } from '../ui';

const BracketMode = lazy(() => import('../BracketMode'));
const CommandPalette = lazy(() => import('../CommandPalette'));
const AsyncPartyView = lazy(() => import('../AsyncPartyView'));
const BigScreenTV = lazy(() => import('../BigScreenTV'));
const AuthModal = lazy(() => import('../AuthModal'));
const SettingsModal = lazy(() => import('../SettingsModal'));
const FriendsHub = lazy(() => import('../FriendsHub'));
const ArchiveHub = lazy(() => import('../ArchiveHub'));
const Lobby = lazy(() => import('./Lobby'));
const GroupShowdown = lazy(() => import('./GroupShowdown'));
const Results = lazy(() => import('./Results'));

function LazyFallback() {
  return <div className="min-h-dvh ambient-bg" aria-busy="true" />;
}

function ReconnectingBanner() {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 bg-stone-900 px-4 py-2 text-center text-sm text-stone-50 dark:bg-stone-100 dark:text-stone-900"
    >
      <WifiOff size={16} aria-hidden="true" />
      Connection lost. Reconnecting; your seat is kept for 30 seconds.
    </div>
  );
}

const DEFAULT_FILTERS = {
  providers: [],
  includeFree: false,
  includeRent: false,
  maxRuntime: null,
  decades: [],
  watchlistIds: [],
  moodPreset: null,
  localMode: 'off',
  discovery: 'balanced',
  totalRounds: 6,
};

// Unified router for Solo-First Mode (Quick / Deep Dive / Showdown) and Optional Multiplayer Rooms.
export default function GameScreens() {
  const {
    room,
    me,
    connected,
    resuming,
    incomingInvite,
    createRoom,
    joinRoom,
    inviteFriend,
    dismissInvite,
    submitRoomVote,
    undoRoomVote,
    computeNow,
    leave,
  } = useGame();
  const {
    user,
    authModalOpen,
    setAuthModalOpen,
    syncProfile,
    sendFriendRequest,
  } = useAuth();
  const viewport = useVisualViewport();
  const reduced = useReducedMotion();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();

  // Wave 1-3: Curved 3D IMAX Poster Vault, Cmd+K, Async Party, Big-Screen TV & Friends
  const [tvCode, setTvCode] = useState(tvCodeFromUrl);
  const [partyCode, setPartyCode] = useState(partyCodeFromUrl);
  const [stageOpen, setStageOpen] = useState(
    () => !roomCodeFromUrl() && !tvCodeFromUrl() && !partyCodeFromUrl() && !addHandleFromUrl()
  );
  const [vaultFilms, setVaultFilms] = useState([]);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(
    () => Boolean(roomCodeFromUrl()) || Boolean(addHandleFromUrl())
  );
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [serverReadyTick, setServerReadyTick] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(() => cinemaAudio.isEnabled());
  const [quickOverlap, setQuickOverlap] = useState(null); // { friend, recommendations, chemistry }
  const hydratedUserIdRef = useRef(null);

  // Catalog metadata (providers, mood presets, decades, localMedia status)
  const [meta, setMeta] = useState(null);
  const [showcaseFilms, setShowcaseFilms] = useState([]);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    providers: readPreferredProviders(),
  }));
  const [format, setFormat] = useState('quick'); // 'quick' | 'deep' | 'bracket'
  const [seedMovie, setSeedMovie] = useState(null);
  const [watchlistInfo, setWatchlistInfo] = useState(null);
  const [livePoolSize, setLivePoolSize] = useState(null);
  const [region, setRegion] = useState(readRegion);

  // Local Screening Room persistence (Saved List, Seen IDs, Watch Diary, Past Programmes)
  const [savedMovies, setSavedMovies] = useState(readSavedMovies);
  const [seenIds, setSeenIds] = useState(readSeenIds);
  const [diary, setDiary] = useState(readDiary);
  const [useDiaryPrior, setUseDiaryPrior] = useState(readUseDiaryPrior);
  const [programmes, setProgrammes] = useState(readProgrammes);
  const savedIds = useMemo(() => new Set(savedMovies.map((m) => m.id)), [savedMovies]);
  const likedHistoryIds = useMemo(
    () => (useDiaryPrior ? diary.filter((d) => d.rating === 'loved').map((d) => d.id) : []),
    [diary, useDiaryPrior]
  );

  // Solo calibration & Cinema Showdown bracket state
  const [solo, setSolo] = useState(null);
  const [bracket, setBracket] = useState(null); // { films, poolSize, customWatchlistIds? }
  const [revealing, setRevealing] = useState(false);
  const [soloBusy, setSoloBusy] = useState(false);
  const [steeringBusy, setSteeringBusy] = useState(false);
  const [extendingBusy, setExtendingBusy] = useState(false);
  const [soloActionBusyId, setSoloActionBusyId] = useState(null);
  const [soloError, setSoloError] = useState(null);
  const [roomVoteBusy, setRoomVoteBusy] = useState(false);
  const archivedSessionsRef = useRef(new Set());

  const archiveProgramme = useCallback((entry) => {
    setProgrammes((prev) => {
      const next = [entry, ...prev.filter((p) => p.id !== entry.id)].slice(0, 12);
      writeProgrammes(next);
      return next;
    });
  }, []);

  // Auto-rehydrate Vault, providers, and showcase when backend recovers from a Render cold start.
  useEffect(() => {
    const onReady = () => setServerReadyTick((n) => n + 1);
    window.addEventListener('mm:server-ready', onReady);
    return () => window.removeEventListener('mm:server-ready', onReady);
  }, []);

  useEffect(() => {
    let active = true;
    fetchShowcase(9, filters.moodPreset || null)
      .then((data) => {
        if (active && Array.isArray(data.films)) setShowcaseFilms(data.films);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filters.moodPreset, serverReadyTick]);

  useEffect(() => {
    let active = true;
    fetchProviders(region)
      .then((data) => {
        if (active) setMeta(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [region, serverReadyTick]);

  // Fetch curated 32-film lineup for the Curved 3D IMAX Poster Vault.
  useEffect(() => {
    let active = true;
    fetchCatalogVault()
      .then((data) => {
        if (active && Array.isArray(data?.films)) setVaultFilms(data.films);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [serverReadyTick]);

  // Global Cmd+K / Ctrl+K command palette shortcut.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled(cinemaAudio.toggle());
  }, []);

  // Hydrate local Screening Room state from cloud profile when signed in.
  useEffect(() => {
    if (!user) {
      hydratedUserIdRef.current = null;
      return;
    }
    if (hydratedUserIdRef.current === user.id) return;
    hydratedUserIdRef.current = user.id;
    const d = user.data || {};
    if (Array.isArray(d.savedMovies)) {
      setSavedMovies(d.savedMovies);
      writeSavedMovies(d.savedMovies);
    }
    if (Array.isArray(d.seenIds)) {
      setSeenIds(d.seenIds);
      writeSeenIds(d.seenIds);
    }
    if (Array.isArray(d.diary)) {
      setDiary(d.diary);
      writeDiary(d.diary);
    }
    if (Array.isArray(d.programmes)) {
      setProgrammes(d.programmes);
      writeProgrammes(d.programmes);
    }
    if (Array.isArray(d.providers) && d.providers.length > 0) {
      setFilters((prev) => ({ ...prev, providers: d.providers }));
      writePreferredProviders(d.providers);
    }
    if (d.region) {
      setRegion(d.region);
      writeRegion(d.region);
    }
    if (typeof d.useDiaryPrior === 'boolean') {
      setUseDiaryPrior(d.useDiaryPrior);
      writeUseDiaryPrior(d.useDiaryPrior);
    }
  }, [user]);

  // Handle ?add=@handle friend link automatically once signed in (or prompt sign-in if guest).
  useEffect(() => {
    const addHandle = addHandleFromUrl();
    if (!addHandle) return;
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (user.handle.toLowerCase() !== addHandle) {
      sendFriendRequest({ handle: addHandle }).catch(() => {});
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('add');
    window.history.replaceState(null, '', url);
  }, [user, sendFriendRequest, setAuthModalOpen]);

  // Debounced cloud sync of Screening Room state whenever signed in.
  useEffect(() => {
    if (!user || hydratedUserIdRef.current !== user.id) return undefined;
    const id = setTimeout(() => {
      syncProfile({
        data: {
          savedMovies,
          seenIds,
          diary,
          programmes,
          providers: filters.providers || [],
          region,
          useDiaryPrior,
        },
      }).catch(() => {});
    }, 650);
    return () => clearTimeout(id);
  }, [user, savedMovies, seenIds, diary, programmes, filters.providers, region, useDiaryPrior, syncProfile]);

  const getLocalMigrationData = useCallback(
    () => ({
      savedMovies,
      seenIds,
      diary,
      programmes,
      providers: filters.providers || [],
      region,
      useDiaryPrior,
    }),
    [savedMovies, seenIds, diary, programmes, filters.providers, region, useDiaryPrior]
  );

  const handleInviteFriendToNewRoom = useCallback(
    async (friend) => {
      const displayName = user?.name || 'Host';
      const created = await createRoom(displayName, filters);
      if (created?.ok && friend?.id) {
        await inviteFriend(friend.id);
      }
    },
    [user, filters, createRoom, inviteFriend]
  );

  const handleAcceptInvite = useCallback(
    async (invite) => {
      if (!invite?.roomCode) return;
      const displayName = user?.name || 'Guest';
      const reply = await joinRoom(invite.roomCode, displayName);
      if (reply?.ok) {
        dismissInvite();
        setStageOpen(false);
        setSolo(null);
        setBracket(null);
        setQuickOverlap(null);
      }
    },
    [user, joinRoom, dismissInvite]
  );

  const handleChangeRegion = useCallback((nextRegion) => {
    setRegion(nextRegion);
    writeRegion(nextRegion);
  }, []);

  const handleChangeFormat = useCallback((nextFormat) => {
    setFormat(nextFormat);
    setFilters((prev) => ({
      ...prev,
      totalRounds: nextFormat === 'deep' ? 10 : nextFormat === 'quick' ? 6 : prev.totalRounds,
    }));
  }, []);

  // Live pool preview count as filters or seen list change (debounced 120ms).
  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      fetchPoolCount({ filters: { ...filters, region }, moodPreset: filters.moodPreset, seenIds })
        .then((res) => {
          if (active && typeof res.poolSize === 'number') setLivePoolSize(res.poolSize);
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [filters, region, seenIds, serverReadyTick]);

  const handleChangeFilters = useCallback((next) => {
    setFilters(next);
    if (Array.isArray(next.providers)) writePreferredProviders(next.providers);
  }, []);

  const handleToggleSave = useCallback((movie) => {
    setSavedMovies((prev) => {
      const exists = prev.some((m) => m.id === movie.id);
      const next = exists
        ? prev.filter((m) => m.id !== movie.id)
        : [
            {
              id: movie.id,
              title: movie.title,
              year: movie.year,
              runtime: movie.runtime,
              posterUrl: movie.posterUrl,
            },
            ...prev,
          ];
      writeSavedMovies(next);
      return next;
    });
  }, []);

  const handleRemoveSaved = useCallback((movieId) => {
    setSavedMovies((prev) => {
      const next = prev.filter((m) => m.id !== movieId);
      writeSavedMovies(next);
      return next;
    });
  }, []);

  const handleAddDiaryMovie = useCallback((movie, rating = 'liked') => {
    if (!movie?.id) return;
    setDiary((prev) => {
      const existing = prev.find((d) => d.id === movie.id);
      const entry = {
        id: movie.id,
        title: movie.title,
        year: movie.year ?? null,
        runtime: movie.runtime ?? null,
        posterUrl: movie.posterUrl ?? null,
        rating: existing ? existing.rating : rating,
        watchedAt: existing?.watchedAt || new Date().toISOString(),
      };
      const next = [entry, ...prev.filter((d) => d.id !== movie.id)];
      writeDiary(next);
      return next;
    });
    setSeenIds((prev) => {
      const next = [...new Set([...prev, movie.id])];
      writeSeenIds(next);
      return next;
    });
  }, []);

  const handleRateDiaryEntry = useCallback((movieId, rating) => {
    setDiary((prev) => {
      const next = prev.map((d) => (d.id === movieId ? { ...d, rating } : d));
      writeDiary(next);
      return next;
    });
  }, []);

  const handleRemoveDiaryEntry = useCallback((movieId) => {
    setDiary((prev) => {
      const next = prev.filter((d) => d.id !== movieId);
      writeDiary(next);
      return next;
    });
    setSeenIds((prev) => {
      const next = prev.filter((id) => id !== movieId);
      writeSeenIds(next);
      return next;
    });
  }, []);

  const handleToggleDiaryPrior = useCallback((enabled) => {
    setUseDiaryPrior(enabled);
    writeUseDiaryPrior(enabled);
  }, []);

  const handleClearSeen = useCallback(() => {
    setSeenIds([]);
    writeSeenIds([]);
    setDiary([]);
    writeDiary([]);
  }, []);

  const handleClearProgrammes = useCallback(() => {
    setProgrammes([]);
    writeProgrammes([]);
  }, []);

  const handleExportBackup = useCallback(() => {
    const payload = {
      app: 'movie-match',
      version: 2,
      exportedAt: new Date().toISOString(),
      savedMovies,
      seenIds,
      diary,
      programmes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'movie-match-screening-room.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [savedMovies, seenIds, diary, programmes]);

  const handleImportBackup = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.savedMovies)) {
      setSavedMovies(data.savedMovies);
      writeSavedMovies(data.savedMovies);
    }
    if (Array.isArray(data.seenIds)) {
      const ids = data.seenIds.map(Number).filter(Number.isFinite);
      setSeenIds(ids);
      writeSeenIds(ids);
    }
    if (Array.isArray(data.diary)) {
      setDiary(data.diary);
      writeDiary(data.diary);
    }
    if (Array.isArray(data.programmes)) {
      setProgrammes(data.programmes);
      writeProgrammes(data.programmes);
    }
  }, []);

  const triggerRevealIfNeeded = useCallback(
    (res) => {
      if (res?.done && !reduced) {
        setRevealing(true);
        setTimeout(() => setRevealing(false), 780);
      }
      if (res?.done && res.recommendations?.length > 0 && !archivedSessionsRef.current.has(res.sessionId)) {
        archivedSessionsRef.current.add(res.sessionId);
        archiveProgramme({
          id: res.sessionId || `solo-${Date.now()}`,
          date: new Date().toISOString(),
          mode: 'solo',
          rounds: res.totalRounds,
          picks: res.recommendations.slice(0, 3).map((r) => ({
            id: r.movie.id,
            title: r.movie.title,
            year: r.movie.year,
            posterUrl: r.movie.posterUrl,
            matchPct: r.matchPct,
          })),
          fingerprint: res.tasteSignal?.fingerprint ?? null,
        });
        // Gently reinforce the signed-in user's rolling 384d long-term taste vector.
        if (user) {
          syncProfile({
            reinforceMovieIds: res.recommendations.slice(0, 3).map((r) => r.movie.id),
          }).catch(() => {});
        }
      }
    },
    [reduced, archiveProgramme, user, syncProfile]
  );

  const handleStartSolo = useCallback(
    async (overrides = {}) => {
      setSoloBusy(true);
      setSoloError(null);
      try {
        const effectiveMood =
          overrides.moodPreset !== undefined ? overrides.moodPreset : filters.moodPreset;
        const effectiveSeed =
          overrides.seedMovie !== undefined ? overrides.seedMovie : seedMovie;
        const targetRounds =
          overrides.totalRounds || (format === 'deep' ? 10 : filters.totalRounds || 6);
        const res = await startSoloCalibration({
          filters: { ...filters, moodPreset: effectiveMood, region },
          moodPreset: effectiveMood,
          totalRounds: targetRounds,
          seenIds,
          seedMovieId: effectiveSeed?.id ?? null,
          likedHistoryIds,
        });
        setBracket(null);
        setSolo(res);
        if (res.done) triggerRevealIfNeeded(res);
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [filters, format, region, seenIds, seedMovie, likedHistoryIds, triggerRevealIfNeeded]
  );

  const handleStartBracket = useCallback(
    async (overrides = {}) => {
      setSoloBusy(true);
      setSoloError(null);
      try {
        const effectiveMood =
          overrides.moodPreset !== undefined ? overrides.moodPreset : filters.moodPreset;
        const res = await startBracket({
          filters: { ...filters, moodPreset: effectiveMood, region },
          moodPreset: effectiveMood,
          seenIds,
        });
        setSolo(null);
        setBracket(res);
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [filters, region, seenIds]
  );

  const handleStartSavedList = useCallback(
    async (savedMovieIds) => {
      setSoloBusy(true);
      setSoloError(null);
      try {
        const res = await startSoloCalibration({
          filters: { ...DEFAULT_FILTERS, watchlistIds: savedMovieIds, totalRounds: filters.totalRounds || 6 },
          moodPreset: null,
          totalRounds: filters.totalRounds || 6,
          seenIds: [],
        });
        setBracket(null);
        setSolo(res);
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [filters.totalRounds]
  );

  const handleStartSavedBracket = useCallback(async (savedMovieIds) => {
    setSoloBusy(true);
    setSoloError(null);
    try {
      const res = await startBracket({
        filters: { ...DEFAULT_FILTERS, watchlistIds: savedMovieIds },
        moodPreset: null,
        seenIds: [],
      });
      setSolo(null);
      setBracket({ ...res, customWatchlistIds: savedMovieIds });
    } catch (err) {
      setSoloError(err.code || err.message || 'bad_request');
    } finally {
      setSoloBusy(false);
    }
  }, []);

  const handleSoloVote = useCallback(
    async ({ winnerId, loserId, neither }) => {
      if (!solo?.sessionId || soloBusy) return;
      cinemaAudio.shutterClick(neither ? 520 : 840);
      setSoloBusy(true);
      setSoloError(null);
      try {
        const res = await submitSoloVote({
          sessionId: solo.sessionId,
          winnerId,
          loserId,
          neither,
        });
        setSolo(res);
        if (res.done) {
          cinemaAudio.lightsDown();
          triggerRevealIfNeeded(res);
        }
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloBusy(false);
      }
    },
    [solo, soloBusy, triggerRevealIfNeeded]
  );

  const handleSoloUndo = useCallback(async () => {
    if (!solo?.sessionId || soloBusy) return;
    setSoloBusy(true);
    setSoloError(null);
    try {
      const res = await undoSoloVote({ sessionId: solo.sessionId });
      setSolo(res);
    } catch (err) {
      setSoloError(err.code || err.message || 'bad_request');
    } finally {
      setSoloBusy(false);
    }
  }, [solo, soloBusy]);

  const handleSoloSteer = useCallback(
    async (axisId, direction) => {
      if (!solo?.sessionId || steeringBusy) return;
      setSteeringBusy(true);
      setSoloError(null);
      try {
        const res = await steerSoloVector({ sessionId: solo.sessionId, axisId, direction });
        setSolo((prev) =>
          prev
            ? {
                ...prev,
                recommendations: res.recommendations,
                tasteSignal: res.tasteSignal,
                steerHistory: res.steerHistory,
                pivotTitle: null,
              }
            : prev
        );
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSteeringBusy(false);
      }
    },
    [solo, steeringBusy]
  );

  const handleSoloExtend = useCallback(async () => {
    if (!solo?.sessionId || extendingBusy) return;
    setExtendingBusy(true);
    setSoloError(null);
    try {
      const res = await extendSoloSession({ sessionId: solo.sessionId, extraRounds: 3 });
      archivedSessionsRef.current.delete(solo.sessionId);
      setSolo(res);
    } catch (err) {
      setSoloError(err.code || err.message || 'bad_request');
    } finally {
      setExtendingBusy(false);
    }
  }, [solo, extendingBusy]);

  const handleFetchDoubleFeature = useCallback(
    (movieId) => fetchDoubleFeature({ movieId, filters: { ...filters, region }, seenIds }),
    [filters, region, seenIds]
  );

  const handleSoloMoreLikeThis = useCallback(
    async (movie) => {
      setSoloActionBusyId(movie.id);
      setSoloError(null);
      try {
        const res = await fetchSimilarMovies({ movieId: movie.id, filters, seenIds });
        setSolo((prev) =>
          prev
            ? {
                ...prev,
                recommendations: res.recommendations,
                pivotTitle: res.seedTitle || movie.title,
              }
            : prev
        );
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloActionBusyId(null);
      }
    },
    [filters, seenIds]
  );

  const handleSoloAction = useCallback(
    async (action, movieId, movieObj = null) => {
      if (!solo?.sessionId) return;
      setSoloActionBusyId(movieId);
      if (action === 'mark_seen') {
        if (movieObj) {
          handleAddDiaryMovie(movieObj, 'liked');
        } else {
          setSeenIds((prev) => {
            const next = [...new Set([...prev, movieId])];
            writeSeenIds(next);
            return next;
          });
        }
      }
      try {
        const res = await submitSoloAction({ sessionId: solo.sessionId, action, movieId });
        setSolo((prev) => (prev ? { ...prev, recommendations: res.recommendations } : prev));
      } catch (err) {
        setSoloError(err.code || err.message || 'bad_request');
      } finally {
        setSoloActionBusyId(null);
      }
    },
    [solo, handleAddDiaryMovie]
  );

  const handleBracketComplete = useCallback(
    ({ champion, runnerUps }) => {
      if (!champion) return;
      archiveProgramme({
        id: `bracket-${champion.id}-${Date.now()}`,
        date: new Date().toISOString(),
        mode: 'bracket',
        picks: [champion, ...(runnerUps || [])].slice(0, 3).map((m) => ({
          id: m.id,
          title: m.title,
          year: m.year,
          posterUrl: m.posterUrl,
        })),
        fingerprint: null,
      });
    },
    [archiveProgramme]
  );

  const handleRoomVote = useCallback(
    async ({ winnerId, loserId, neither }) => {
      if (roomVoteBusy) return;
      setRoomVoteBusy(true);
      await submitRoomVote({ winnerId, loserId, neither });
      setRoomVoteBusy(false);
    },
    [roomVoteBusy, submitRoomVote]
  );

  const handleRoomUndo = useCallback(async () => {
    if (roomVoteBusy) return;
    setRoomVoteBusy(true);
    await undoRoomVote();
    setRoomVoteBusy(false);
  }, [roomVoteBusy, undoRoomVote]);

  const handleEnterFromStage = useCallback(
    (action = 'console', opts = {}) => {
      setStageOpen(false);
      if (opts.moodPreset !== undefined) {
        setFilters((prev) => ({ ...prev, moodPreset: opts.moodPreset }));
      }
      if (opts.seedMovie !== undefined) {
        setSeedMovie(opts.seedMovie);
      }
      if (action === 'start_solo') {
        setFriendsOpen(false);
        setArchiveOpen(false);
        handleStartSolo({
          moodPreset: opts.moodPreset,
          seedMovie: opts.seedMovie,
        });
      } else if (action === 'archive') {
        setFriendsOpen(false);
        setArchiveOpen(true);
      } else if (action === 'friends' || action === 'multiplayer') {
        setArchiveOpen(false);
        setFriendsOpen(true);
      } else if (action === 'bracket') {
        setFriendsOpen(false);
        setArchiveOpen(false);
        setFormat('bracket');
        handleStartBracket({ moodPreset: opts.moodPreset });
      } else {
        setFriendsOpen(false);
        setArchiveOpen(false);
      }
    },
    [handleStartSolo, handleStartBracket]
  );

  const handleCmdKAction = useCallback(
    (actionId) => {
      setStageOpen(false);
      if (actionId === 'stage') {
        setSolo(null);
        setBracket(null);
        setFriendsOpen(false);
        setArchiveOpen(false);
        setStageOpen(true);
      } else if (actionId === 'quick') {
        setFriendsOpen(false);
        setArchiveOpen(false);
        setFormat('quick');
        setFilters((prev) => ({ ...prev, totalRounds: 6 }));
        handleStartSolo();
      } else if (actionId === 'deep') {
        setFriendsOpen(false);
        setArchiveOpen(false);
        setFormat('deep');
        setFilters((prev) => ({ ...prev, totalRounds: 10 }));
        handleStartSolo();
      } else if (actionId === 'bracket') {
        setFriendsOpen(false);
        setArchiveOpen(false);
        setFormat('bracket');
        handleStartBracket();
      } else if (actionId === 'friends' || actionId === 'multiplayer') {
        setSolo(null);
        setBracket(null);
        setArchiveOpen(false);
        setFriendsOpen(true);
      } else if (actionId === 'screening_room') {
        setSolo(null);
        setBracket(null);
        setFriendsOpen(false);
        setArchiveOpen(true);
      }
    },
    [handleStartSolo, handleStartBracket]
  );

  const handleCmdKSeedFilm = useCallback((movie) => {
    setStageOpen(false);
    setFriendsOpen(false);
    setArchiveOpen(false);
    setSolo(null);
    setBracket(null);
    setSeedMovie(movie);
    setFormat('quick');
  }, []);

  const paletteOverlay = (
    <Suspense fallback={null}>
      <AnimatePresence>
        {cmdkOpen && (
          <CommandPalette
            open={cmdkOpen}
            onClose={() => setCmdkOpen(false)}
            theme={theme}
            soundEnabled={soundEnabled}
            onToggleTheme={toggleTheme}
            onToggleSound={handleToggleSound}
            onOpenSettings={() => setSettingsOpen(true)}
            onSelectAction={handleCmdKAction}
            onSeedFilm={handleCmdKSeedFilm}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            region={region}
            onChangeRegion={handleChangeRegion}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            useDiaryPrior={useDiaryPrior}
            onToggleDiaryPrior={handleToggleDiaryPrior}
            seenCount={seenIds.length}
            onClearSeen={handleClearSeen}
            onExportBackup={handleExportBackup}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {authModalOpen && (
          <AuthModal
            open={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            getLocalMigrationData={getLocalMigrationData}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {incomingInvite && (
          <InviteToast
            invite={incomingInvite}
            onAccept={handleAcceptInvite}
            onDismiss={dismissInvite}
          />
        )}
      </AnimatePresence>
    </Suspense>
  );

  const handleCreateAsyncParty = useCallback(
    async ({ hostName, title }) => {
      const created = await createAsyncParty({
        hostName,
        title,
        filters: { ...filters, region },
      });
      const url = new URL(window.location.href);
      url.search = `?party=${encodeURIComponent(created.code)}`;
      window.history.replaceState(null, '', url);
      setPartyCode(created.code);
    },
    [filters, region]
  );

  const handleExitPartyOrTv = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('party');
    url.searchParams.delete('tv');
    window.history.replaceState(null, '', url);
    setPartyCode('');
    setTvCode('');
  }, []);

  // --- Big-Screen Living-Room TV Spectator Mode (?tv=CODE) ---
  if (tvCode) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <BigScreenTV code={tvCode} onExit={handleExitPartyOrTv} />
      </Suspense>
    );
  }

  // --- Async 48h Watch Party Link (?party=CODE) ---
  if (partyCode) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AsyncPartyView
          code={partyCode}
          savedIds={savedIds}
          onToggleSave={handleToggleSave}
          region={region}
          onExit={handleExitPartyOrTv}
        />
        {paletteOverlay}
      </Suspense>
    );
  }

  // --- Multiplayer room takes precedence when active ---
  if (room) {
    let screen;
    if (room.phase === 'lobby') {
      screen = <Lobby meta={meta} />;
    } else if (room.phase === 'showdown') {
      screen = <GroupShowdown savedIds={savedIds} onToggleSave={handleToggleSave} region={region} />;
    } else if (room.phase === 'consensus') {
      screen = <Results savedIds={savedIds} onToggleSave={handleToggleSave} region={region} />;
    } else {
      const calib = room.calibration;
      screen = (
        <PairwiseRound
          round={calib?.round ?? 1}
          totalRounds={calib?.totalRounds ?? room.totalRounds ?? 6}
          calibrationStage={calib?.calibrationStage ?? 'coarse'}
          poolSize={room.poolSize}
          pair={calib?.pair ?? null}
          tasteSignal={calib?.tasteSignal ?? null}
          busy={roomVoteBusy}
          canUndo={Boolean(calib?.canUndo)}
          onVote={handleRoomVote}
          onUndo={handleRoomUndo}
          onLeave={leave}
          leaveLabel={t('round.leave')}
          players={room.players}
          you={room.you}
          isHost={Boolean(me?.isHost)}
          onComputeNow={computeNow}
          waitingForOthers={Boolean(calib?.finished)}
        />
      );
    }

    return (
      <div
        className="group/app fixed inset-x-0 flex flex-col"
        style={{ top: viewport.top, height: viewport.height }}
      >
        {!connected && <ReconnectingBanner />}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Suspense fallback={<LazyFallback />}>{screen}</Suspense>
        </div>
      </div>
    );
  }

  // Reclaiming a saved multiplayer seat on reload
  if (resuming && connected) {
    return <div className="min-h-dvh ambient-bg" aria-busy="true" />;
  }

  // --- Cinema Showdown 8-Film Bracket ---
  if (bracket?.films?.length >= 4) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <BracketMode
          films={bracket.films}
          poolSize={bracket.poolSize}
          region={region}
          savedIds={savedIds}
          onToggleSave={handleToggleSave}
          onFetchDoubleFeature={handleFetchDoubleFeature}
          onComplete={handleBracketComplete}
          onRestart={() => {
            if (bracket.customWatchlistIds) {
              handleStartSavedBracket(bracket.customWatchlistIds);
            } else {
              handleStartBracket();
            }
          }}
          onLeave={() => {
            setBracket(null);
            setSoloError(null);
          }}
        />
      </Suspense>
    );
  }

  // --- Brief Theatrical Projector Reveal Transition ---
  if (revealing && solo?.done) {
    return <ProjectorReveal fingerprint={solo.tasteSignal?.fingerprint ?? null} />;
  }

  // --- Solo Calibration Round ---
  if (solo && !solo.done) {
    return (
      <PairwiseRound
        round={solo.round}
        totalRounds={solo.totalRounds}
        calibrationStage={solo.calibrationStage}
        poolSize={solo.poolSize}
        pair={solo.pair}
        tasteSignal={solo.tasteSignal ?? null}
        busy={soloBusy}
        canUndo={Boolean(solo.canUndo)}
        onVote={handleSoloVote}
        onUndo={handleSoloUndo}
        onLeave={() => {
          setSolo(null);
          setSoloError(null);
        }}
        leaveLabel={t('round.filtersBack')}
      />
    );
  }

  // --- Solo Results Breakdown ---
  if (solo && solo.done) {
    const tasteTags = [
      ...new Set(
        (solo.recommendations || []).flatMap((r) => r.whyItWon?.matchingTags || [])
      ),
    ].slice(0, 5);
    const canExtend = (solo.totalRounds || 6) < 15 && !solo.pivotTitle;

    return (
      <div className="min-h-dvh ambient-bg flex flex-col">
        <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSolo(null);
              setSoloError(null);
            }}
            className={`${quietButton} cursor-pointer`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {t('results.adjustFilters')}
          </button>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
          <div className="w-full max-w-4xl space-y-8">
            <div className="text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                {solo.pivotTitle ? t('results.pivotEyebrow') : t('results.eyebrow')}
              </p>
              <h1 className="mt-1 font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
                {solo.pivotTitle ? t('results.moreLike', { title: solo.pivotTitle }) : t('results.title')}
              </h1>
              <p className={`mt-2 text-sm ${mutedText}`}>
                {solo.pivotTitle
                  ? t('results.pivotSub')
                  : t('results.convergedSub', {
                      count: solo.poolSize?.toLocaleString() ?? '3,772',
                      rounds: solo.totalRounds,
                    })}
              </p>
              {tasteTags.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Inferred taste signal">
                  <span className={`self-center text-xs mr-1 ${mutedText}`}>{t('results.tasteSignal')}</span>
                  {tasteTags.map((tag) => (
                    <span key={tag} className={tagChip}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <MatchBreakdown
              recommendations={solo.recommendations}
              savedIds={savedIds}
              busyMovieId={soloActionBusyId}
              region={region}
              voteHistory={solo.tasteSignal?.voteHistory ?? []}
              fingerprint={solo.tasteSignal?.fingerprint ?? null}
              steerHistory={solo.steerHistory ?? []}
              steeringBusy={steeringBusy}
              extendingBusy={extendingBusy}
              canExtend={canExtend}
              onSteer={handleSoloSteer}
              onExtend={handleSoloExtend}
              onFetchDoubleFeature={handleFetchDoubleFeature}
              onExportTicket={() =>
                exportScreeningTicketPNG({
                  eyebrow: solo.pivotTitle
                    ? `MORE LIKE ${solo.pivotTitle.toUpperCase()}`
                    : `${solo.totalRounds}-ROUND SOLO PROGRAMME`,
                  recommendations: solo.recommendations,
                  fingerprint: solo.tasteSignal?.fingerprint ?? null,
                  isMultiplayer: false,
                })
              }
              onMarkSeen={(id, movieObj) => handleSoloAction('mark_seen', id, movieObj)}
              onReroll={(id) => handleSoloAction('not_tonight', id)}
              onToggleSave={handleToggleSave}
              onMoreLikeThis={handleSoloMoreLikeThis}
            />

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={soloBusy}
                onClick={handleStartSolo}
                className={`${primaryButton} cursor-pointer`}
              >
                <RotateCcw size={18} aria-hidden="true" />
                {t('results.freshBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSolo(null);
                  setSoloError(null);
                  setFriendsOpen(true);
                }}
                className={`${secondaryButton} cursor-pointer`}
              >
                <Users size={18} aria-hidden="true" />
                {t('results.watchWithSomeone')}
              </button>
            </div>
          </div>
        </main>

        <footer className="relative z-10 px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
          {t('desk.tmdbFooter')}
        </footer>
      </div>
    );
  }

  // --- Instant Zero-Round Friend Taste Overlap ---
  if (quickOverlap) {
    return (
      <div className="min-h-dvh ambient-bg flex flex-col">
        <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => setQuickOverlap(null)}
            className={`${quietButton} cursor-pointer`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </button>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
          <div className="w-full max-w-4xl space-y-7">
            <div className="text-center space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-tungsten">
                Zero-Round Instant Taste Overlap
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 dark:text-stone-50">
                You &amp; {quickOverlap.friend?.name}
              </h1>
              <p className={`text-sm ${mutedText}`}>
                Computed instantly via Nash Social Welfare from both your saved long-term Taste Vectors.
              </p>
            </div>

            {quickOverlap.chemistry && <GroupChemistryCard chemistry={quickOverlap.chemistry} />}

            <MatchBreakdown
              recommendations={quickOverlap.recommendations}
              savedIds={savedIds}
              region={region}
              onToggleSave={handleToggleSave}
              onFetchDoubleFeature={handleFetchDoubleFeature}
              onExportTicket={() =>
                exportScreeningTicketPNG({
                  eyebrow: `INSTANT OVERLAP · YOU & ${(quickOverlap.friend?.name || '').toUpperCase()}`,
                  recommendations: quickOverlap.recommendations,
                  chemistry: quickOverlap.chemistry,
                  isMultiplayer: true,
                })
              }
              isMultiplayer
            />
          </div>
        </main>
        {paletteOverlay}
      </div>
    );
  }

  // --- Dedicated Personal Cinematheque Archive Tab ---
  if (archiveOpen && !solo && !bracket) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <ArchiveHub
          meta={meta}
          region={region}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onOpenCmdK={() => setCmdkOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onNavigateTab={(tab) => {
            setArchiveOpen(false);
            if (tab === 'vault') setStageOpen(true);
            else if (tab === 'friends') setFriendsOpen(true);
            else if (tab === 'calibrate') {
              setStageOpen(false);
              setFriendsOpen(false);
            }
          }}
          savedMovies={savedMovies}
          diary={diary}
          seenCount={seenIds.length}
          programmes={programmes}
          useDiaryPrior={useDiaryPrior}
          onToggleDiaryPrior={handleToggleDiaryPrior}
          onRemoveSaved={handleRemoveSaved}
          onRateDiaryEntry={handleRateDiaryEntry}
          onRemoveDiaryEntry={handleRemoveDiaryEntry}
          onAddDiaryMovie={handleAddDiaryMovie}
          onClearSeen={handleClearSeen}
          onClearProgrammes={handleClearProgrammes}
          onStartSavedList={handleStartSavedList}
          onStartSavedBracket={handleStartSavedBracket}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          busy={soloBusy}
        />
        {paletteOverlay}
      </Suspense>
    );
  }

  // --- Dedicated Friends & Cinema Blend Tab ---
  if (friendsOpen && !solo && !bracket) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <FriendsHub
          meta={meta}
          filters={filters}
          region={region}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onOpenCmdK={() => setCmdkOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onNavigateTab={(tab) => {
            if (tab === 'vault') {
              setFriendsOpen(false);
              setStageOpen(true);
            } else if (tab === 'calibrate') {
              setFriendsOpen(false);
              setStageOpen(false);
            } else if (tab === 'archive') {
              setFriendsOpen(false);
              setArchiveOpen(true);
            }
          }}
          onCreateAsyncParty={handleCreateAsyncParty}
          onInviteFriendToNewRoom={handleInviteFriendToNewRoom}
          onFetchDoubleFeature={handleFetchDoubleFeature}
          savedMovies={savedMovies}
          savedIds={savedIds}
          onToggleSave={handleToggleSave}
          diary={diary}
          programmes={programmes}
        />
        {paletteOverlay}
      </Suspense>
    );
  }

  // --- Full-Viewport Curved 3D IMAX Poster Vault Opening Screen ---
  if (stageOpen && !solo && !bracket) {
    return (
      <>
        <CinemaLanding
          vaultFilms={vaultFilms}
          catalogCount={meta?.catalogCount || 3772}
          archiveCount={savedMovies.length + diary.length + programmes.length}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onOpenCmdK={() => setCmdkOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onEnterApp={handleEnterFromStage}
        />
        {paletteOverlay}
      </>
    );
  }

  // --- Solo-First Director's Calibration Desk ---
  return (
    <>
      <HomeScreen
        meta={meta}
        showcaseFilms={showcaseFilms}
        filters={filters}
        onChangeFilters={handleChangeFilters}
        watchlistInfo={watchlistInfo}
        onWatchlistChange={setWatchlistInfo}
        livePoolSize={livePoolSize}
        region={region}
        onChangeRegion={handleChangeRegion}
        format={format}
        onChangeFormat={handleChangeFormat}
        seedMovie={seedMovie}
        onSelectSeedMovie={setSeedMovie}
        onOpenStage={() => setStageOpen(true)}
        onOpenFriends={() => setFriendsOpen(true)}
        onOpenArchive={() => setArchiveOpen(true)}
        onOpenCmdK={() => setCmdkOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onStartSolo={handleStartSolo}
        onStartBracket={handleStartBracket}
        soloStarting={soloBusy}
        soloError={soloError}
        savedMovies={savedMovies}
        diary={diary}
        programmes={programmes}
      />
      {paletteOverlay}
    </>
  );
}
