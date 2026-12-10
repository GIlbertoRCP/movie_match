// Room manager: the impure shell around the pure reducer in room.js.
// Owns room storage, session tokens, reconnect grace periods, per-player
// active-learning calibration sessions, and group consensus computation.

import crypto from 'crypto';
import { createRoom, reduce, sanitizeFilters, toPublicState } from './room.js';
import {
  DEFAULT_TIMINGS,
  ERRORS,
  PHASES,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from './constants.js';
import {
  computeTasteSignal,
  createCalibrationSession,
  getPublicPair,
  recordVote,
  selectBracketFilms,
  undoLastVote,
} from '../engine/preference.js';
import { computeConsensus, computeGroupChemistry } from '../engine/consensus.js';
import { resolveWatchlist } from '../engine/watchlist.js';

export class GameError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function normalizeRoomCode(value) {
  return typeof value === 'string'
    ? value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_CODE_LENGTH)
    : '';
}

export function createRoomManager({
  store,
  localMedia = null,
  timings = DEFAULT_TIMINGS,
  clock = () => Date.now(),
  random = Math.random,
  onRoomChange = () => {},
  onConsensus = () => {},
} = {}) {
  if (!store) throw new Error('createRoomManager needs a vector store');
  const t = { ...DEFAULT_TIMINGS, ...timings };

  // code -> { state, graceTimers: Map, playerSessions: Map<playerId, session>, candidateIndices: number[], consensus: object|null }
  const rooms = new Map();
  // token -> { code, playerId }
  const sessions = new Map();

  function generateCode() {
    for (let attempt = 0; attempt < 1_000; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!rooms.has(code)) return code;
    }
    throw new Error('Could not allocate a room code');
  }

  function getRoom(code) {
    const room = rooms.get(normalizeRoomCode(code));
    if (!room) throw new GameError(ERRORS.ROOM_NOT_FOUND);
    return room;
  }

  function destroyRoom(code) {
    const room = rooms.get(code);
    if (!room) return;
    room.graceTimers.forEach(clearTimeout);
    rooms.delete(code);
    for (const [token, session] of sessions) {
      if (session.code === code) sessions.delete(token);
    }
  }

  function recomputeConsensus(room) {
    const { state, playerSessions, candidateIndices } = room;
    const playersPayload = state.playerOrder
      .map((id) => {
        const p = state.players[id];
        const sess = playerSessions.get(id);
        if (!p || !sess) return null;
        return {
          id,
          name: p.name,
          u: sess.u,
          votes: sess.votes,
          seenIds: sess.seenIds,
          rejectedIds: sess.rejectedIds,
        };
      })
      .filter(Boolean);

    // Merge anonymous secret dealbreakers into consensus exclusions + finalist Golden Vetoes & Boost Stars.
    const excluded = new Set(state.excludedMovieIds);
    const boostCounts = new Map();
    for (const fv of Object.values(state.finalistVotes || {})) {
      if (fv?.vetoId) excluded.add(fv.vetoId);
      if (fv?.boostId) boostCounts.set(fv.boostId, (boostCounts.get(fv.boostId) || 0) + 1);
    }

    const recommendations = computeConsensus(store, {
      players: playersPayload,
      candidateIndices,
      excludedIds: excluded,
      mode: state.consensusMode,
      spotlightPlayerId: state.spotlightPlayerId || null,
      boostCounts: boostCounts.size > 0 ? boostCounts : null,
      discovery: state.filters?.discovery || 'balanced',
      k: 3,
    });

    const chemistry = computeGroupChemistry(store, playersPayload);
    const completedPlayers = state.playerOrder.filter((id) => state.players[id]?.finished).length;
    const vetoCount = Object.values(state.finalistVotes || {}).filter((v) => v?.vetoId).length;
    const boostTotal = [...boostCounts.values()].reduce((a, b) => a + b, 0);

    room.consensus = {
      mode: state.consensusMode,
      spotlightPlayerId: state.spotlightPlayerId || null,
      recommendations,
      chemistry,
      vetoCount,
      boostTotal,
      completedPlayers,
      totalPlayers: playersPayload.length,
    };
    return room.consensus;
  }

  function dispatch(code, event) {
    const room = rooms.get(code);
    if (!room) throw new GameError(ERRORS.ROOM_NOT_FOUND);
    const previous = room.state;
    const { state, error, result } = reduce(previous, event);
    if (error) throw new GameError(error);
    if (state === previous) return result;

    room.state = state;
    if (state.playerOrder.length === 0) {
      destroyRoom(code);
      return result;
    }

    const consensusTrigger =
      state.phase === PHASES.CONSENSUS &&
      (previous.phase !== PHASES.CONSENSUS ||
        previous.consensusMode !== state.consensusMode ||
        previous.spotlightPlayerId !== state.spotlightPlayerId ||
        previous.finalistVotes !== state.finalistVotes ||
        previous.excludedMovieIds !== state.excludedMovieIds);

    if (consensusTrigger) {
      recomputeConsensus(room);
    } else if (state.phase !== PHASES.CONSENSUS) {
      room.consensus = null;
    }

    onRoomChange(code);
    if (consensusTrigger) {
      onConsensus(code, room.consensus);
    }
    return result;
  }

  function issueSession(code, playerId) {
    const token = crypto.randomBytes(24).toString('base64url');
    sessions.set(token, { code, playerId });
    return token;
  }

  function addPlayer(code, name) {
    const playerId = crypto.randomUUID();
    dispatch(code, { type: 'join', playerId, name, now: clock() });
    return { code, playerId, token: issueSession(code, playerId) };
  }

  function leave(code, playerId) {
    const room = rooms.get(code);
    if (!room?.state.players[playerId]) return;
    clearTimeout(room.graceTimers.get(playerId));
    room.graceTimers.delete(playerId);
    room.playerSessions.delete(playerId);
    for (const [token, session] of sessions) {
      if (session.code === code && session.playerId === playerId) sessions.delete(token);
    }
    dispatch(code, { type: 'remove', playerId, now: clock() });
  }

  function applyDealbreakersToFilter(baseFilter, dealbreakers = {}) {
    const entries = Object.values(dealbreakers || {});
    if (entries.length === 0) return baseFilter;
    const excludeGenres = [...new Set(entries.map((d) => d.noGenre).filter(Boolean))];
    let maxRuntime = baseFilter.maxRuntime ?? null;
    for (const d of entries) {
      if (d.maxRuntime && Number.isFinite(d.maxRuntime)) {
        maxRuntime = maxRuntime ? Math.min(maxRuntime, d.maxRuntime) : d.maxRuntime;
      }
    }
    let minYear = baseFilter.minYear ?? null;
    for (const d of entries) {
      if (d.minYear && Number.isFinite(d.minYear)) {
        minYear = minYear ? Math.max(minYear, d.minYear) : d.minYear;
      }
    }
    return {
      ...baseFilter,
      maxRuntime,
      minYear,
      excludeGenres: excludeGenres.length > 0 ? excludeGenres : null,
    };
  }

  async function resolveFilter(rawFilter, dealbreakers = {}) {
    const clean = sanitizeFilters(rawFilter);
    const effective = applyDealbreakersToFilter(
      {
        ...clean,
        internationalOnly: clean.moodPreset === 'international',
      },
      dealbreakers
    );
    if (localMedia?.enabled && clean.localMode !== 'off') {
      try {
        const { ids } = await localMedia.getOwnedIds(store);
        effective.localOwnedIds = ids;
      } catch {
        // Best-effort local media lookup.
      }
    }
    return effective;
  }

  const sweeper = setInterval(() => {
    const cutoff = clock() - t.idleRoomMs;
    for (const [code, room] of rooms) {
      if (room.state.lastActivityAt < cutoff) destroyRoom(code);
    }
  }, Math.min(60_000, t.idleRoomMs));
  sweeper.unref?.();

  return {
    createRoom(name, filters = {}) {
      const code = generateCode();
      const state = createRoom({ code, now: clock(), filters });
      state.poolSize = store.filterIndices({
        ...state.filters,
        internationalOnly: state.filters.moodPreset === 'international',
      }).length;
      rooms.set(code, {
        state,
        graceTimers: new Map(),
        playerSessions: new Map(),
        candidateIndices: [],
        consensus: null,
      });
      try {
        return addPlayer(code, name);
      } catch (error) {
        rooms.delete(code);
        throw error;
      }
    },

    joinRoom(code, name) {
      return addPlayer(getRoom(code).state.code, name);
    },

    resume(code, token) {
      const session = typeof token === 'string' ? sessions.get(token) : undefined;
      if (!session || session.code !== normalizeRoomCode(code)) {
        throw new GameError(ERRORS.INVALID_SESSION);
      }
      const room = getRoom(session.code);
      clearTimeout(room.graceTimers.get(session.playerId));
      room.graceTimers.delete(session.playerId);
      dispatch(session.code, { type: 'reconnect', playerId: session.playerId, now: clock() });
      return { code: session.code, playerId: session.playerId };
    },

    setFilters(code, playerId, filters) {
      const room = getRoom(code);
      dispatch(room.state.code, { type: 'set_filters', playerId, filters, now: clock() });
      const updated = rooms.get(room.state.code);
      if (updated) {
        const mergedFilter = applyDealbreakersToFilter(
          {
            ...updated.state.filters,
            internationalOnly: updated.state.filters.moodPreset === 'international',
          },
          updated.state.dealbreakers
        );
        updated.state = {
          ...updated.state,
          poolSize: store.filterIndices(mergedFilter).length,
        };
        onRoomChange(room.state.code);
      }
    },

    setDealbreaker(code, playerId, dealbreaker) {
      const room = getRoom(code);
      dispatch(room.state.code, { type: 'set_dealbreaker', playerId, dealbreaker, now: clock() });
      const updated = rooms.get(room.state.code);
      if (updated) {
        const mergedFilter = applyDealbreakersToFilter(
          {
            ...updated.state.filters,
            internationalOnly: updated.state.filters.moodPreset === 'international',
          },
          updated.state.dealbreakers
        );
        updated.state = {
          ...updated.state,
          poolSize: store.filterIndices(mergedFilter).length,
        };
        onRoomChange(room.state.code);
      }
    },

    mergeWatchlist(code, playerId, { text = null, ids = null } = {}) {
      const room = getRoom(code);
      let resolvedIds = Array.isArray(ids) ? ids : [];
      let parseStats = null;
      if (typeof text === 'string' && text.trim()) {
        parseStats = resolveWatchlist(store, text);
        resolvedIds = parseStats.matchedIds;
      }
      const res = dispatch(room.state.code, {
        type: 'merge_watchlist',
        playerId,
        ids: resolvedIds,
        now: clock(),
      });
      const updated = rooms.get(room.state.code);
      if (updated) {
        updated.state = {
          ...updated.state,
          poolSize: store.filterIndices({
            ...updated.state.filters,
            internationalOnly: updated.state.filters.moodPreset === 'international',
          }).length,
        };
        onRoomChange(room.state.code);
      }
      return {
        ...res,
        matchedCount: parseStats ? parseStats.matchedIds.length : resolvedIds.length,
        totalInput: parseStats ? parseStats.total : resolvedIds.length,
      };
    },

    async startCalibration(code, playerId, { filters, totalRounds, roomMode = 'calibration' } = {}) {
      const room = getRoom(code);
      if (room.state.hostId !== playerId) throw new GameError(ERRORS.NOT_HOST);
      if (
        room.state.phase !== PHASES.LOBBY &&
        room.state.phase !== PHASES.CONSENSUS &&
        room.state.phase !== PHASES.SHOWDOWN
      ) {
        throw new GameError(ERRORS.WRONG_PHASE);
      }

      if (filters || totalRounds != null) {
        dispatch(room.state.code, {
          type: 'set_filters',
          playerId,
          filters: { ...(filters || {}), ...(totalRounds != null ? { totalRounds } : {}) },
          now: clock(),
        });
      }

      const effectiveFilter = await resolveFilter(room.state.filters, room.state.dealbreakers);

      if (roomMode === 'showdown') {
        const bracket = selectBracketFilms(store, {
          filter: effectiveFilter,
          moodPreset: effectiveFilter.moodPreset,
          size: 8,
          random,
        });
        if (bracket.films.length < 4) throw new GameError(ERRORS.EMPTY_POOL);
        dispatch(room.state.code, {
          type: 'start_showdown',
          playerId,
          films: bracket.films,
          poolSize: bracket.poolSize,
          now: clock(),
        });
        return;
      }

      const candidateIndices = store.filterIndices(effectiveFilter);
      if (candidateIndices.length < 2) throw new GameError(ERRORS.EMPTY_POOL);

      const playerSessions = new Map();
      let actualRounds = room.state.totalRounds;
      for (const pid of room.state.playerOrder) {
        const sess = createCalibrationSession(store, {
          filter: effectiveFilter,
          moodPreset: effectiveFilter.moodPreset,
          totalRounds: room.state.totalRounds,
          random,
        });
        playerSessions.set(pid, sess);
        actualRounds = sess.totalRounds;
      }

      room.candidateIndices = candidateIndices;
      room.playerSessions = playerSessions;
      dispatch(room.state.code, {
        type: 'start',
        playerId,
        totalRounds: actualRounds,
        poolSize: candidateIndices.length,
        now: clock(),
      });
    },

    vote(code, playerId, { winnerId = null, loserId = null, neither = false } = {}) {
      const room = getRoom(code);
      if (room.state.phase !== PHASES.CALIBRATING) throw new GameError(ERRORS.WRONG_PHASE);
      const sess = room.playerSessions.get(playerId);
      if (!sess) throw new GameError(ERRORS.UNKNOWN_PLAYER);
      if (sess.done) throw new GameError(ERRORS.ALREADY_FINISHED);

      try {
        recordVote(store, sess, {
          winnerId: winnerId != null ? Number(winnerId) : null,
          loserId: loserId != null ? Number(loserId) : null,
          neither: Boolean(neither),
        });
      } catch {
        throw new GameError(ERRORS.BAD_REQUEST);
      }

      return dispatch(room.state.code, {
        type: 'vote_progress',
        playerId,
        roundsDone: sess.votes.length,
        finished: sess.done,
        now: clock(),
      });
    },

    undoVote(code, playerId) {
      const room = getRoom(code);
      if (room.state.phase !== PHASES.CALIBRATING) throw new GameError(ERRORS.WRONG_PHASE);
      const sess = room.playerSessions.get(playerId);
      if (!sess) throw new GameError(ERRORS.UNKNOWN_PLAYER);
      const undone = undoLastVote(store, sess);
      if (!undone) throw new GameError(ERRORS.BAD_REQUEST);
      return dispatch(room.state.code, {
        type: 'undo_vote',
        playerId,
        roundsDone: sess.votes.length,
        now: clock(),
      });
    },

    computeNow(code, playerId) {
      const room = getRoom(code);
      return dispatch(room.state.code, { type: 'compute_now', playerId, now: clock() });
    },

    setConsensusMode(code, playerId, mode) {
      const room = getRoom(code);
      return dispatch(room.state.code, { type: 'set_consensus_mode', playerId, mode, now: clock() });
    },

    setSpotlight(code, playerId, targetPlayerId) {
      const room = getRoom(code);
      return dispatch(room.state.code, {
        type: 'set_spotlight',
        playerId,
        targetPlayerId,
        now: clock(),
      });
    },

    setFinalistVote(code, playerId, { vetoId, boostId } = {}) {
      const room = getRoom(code);
      const payload = { type: 'set_finalist_vote', playerId, now: clock() };
      if (vetoId !== undefined) payload.vetoId = vetoId;
      if (boostId !== undefined) payload.boostId = boostId;
      return dispatch(room.state.code, payload);
    },

    bracketVote(code, playerId, filmId) {
      const room = getRoom(code);
      return dispatch(room.state.code, { type: 'bracket_vote', playerId, filmId, now: clock() });
    },

    bracketAdvance(code, playerId) {
      const room = getRoom(code);
      return dispatch(room.state.code, { type: 'bracket_advance', playerId, now: clock() });
    },

    excludeMovie(code, playerId, movieId) {
      const room = getRoom(code);
      return dispatch(room.state.code, { type: 'exclude_movie', playerId, movieId, now: clock() });
    },

    disconnect(code, playerId) {
      const room = rooms.get(code);
      if (!room?.state.players[playerId]) return;
      dispatch(code, { type: 'disconnect', playerId, now: clock() });
      if (!rooms.has(code)) return;
      clearTimeout(room.graceTimers.get(playerId));
      const timer = setTimeout(() => {
        room.graceTimers.delete(playerId);
        if (rooms.get(code) !== room || room.state.players[playerId]?.connected !== false) return;
        leave(code, playerId);
      }, t.reconnectGraceMs);
      timer.unref?.();
      room.graceTimers.set(playerId, timer);
    },

    leave,

    getPublicState(code, playerId) {
      const room = rooms.get(code);
      if (!room) return null;
      const sess = room.playerSessions.get(playerId);
      const calibration =
        room.state.phase === PHASES.CALIBRATING && sess
          ? {
              round: sess.round,
              totalRounds: sess.totalRounds,
              roundsDone: sess.votes.length,
              finished: sess.done,
              canUndo: sess.votes.length > 0,
              calibrationStage: sess.round <= sess.params.coarseRounds ? 'coarse' : 'fine',
              tasteSignal: computeTasteSignal(store, sess),
              pair: sess.done ? null : getPublicPair(store, sess),
            }
          : null;
      return toPublicState(room.state, playerId, {
        now: clock(),
        calibration,
        consensus: room.consensus,
      });
    },

    hasRoom: (code) => rooms.has(normalizeRoomCode(code)),
    roomCount: () => rooms.size,

    close() {
      clearInterval(sweeper);
      [...rooms.keys()].forEach(destroyRoom);
    },
  };
}
