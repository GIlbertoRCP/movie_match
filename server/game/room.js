// Pure room state machine for MovieMatch v2 multiplayer consensus rooms.
//
//   lobby ─room:start─▶ calibrating ─all finished / host compute─▶ consensus
//     ▲                                                                 │
//     └───────────────────────── room:start (again) ◀───────────────────┘
//
// `reduce(state, event)` never mutates `state`, never reads the clock (every
// event carries `now`), and never touches sockets or timers.

import { PHASES, LIMITS, ERRORS } from './constants.js';
import { CONSENSUS_MODES, VALID_CONSENSUS_MODES } from '../engine/consensus.js';

export function sanitizeFilters(raw = {}) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const providers = Array.isArray(f.providers)
    ? [...new Set(f.providers.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  const decades = Array.isArray(f.decades)
    ? [...new Set(f.decades.filter((d) => typeof d === 'string' && d.trim()).map((d) => d.trim()))]
    : [];
  const watchlistIds = Array.isArray(f.watchlistIds)
    ? [...new Set(f.watchlistIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  const maxRuntime =
    f.maxRuntime != null && Number.isFinite(Number(f.maxRuntime)) && Number(f.maxRuntime) >= 60
      ? Math.min(300, Math.floor(Number(f.maxRuntime)))
      : null;
  const moodPreset = typeof f.moodPreset === 'string' && f.moodPreset.trim() ? f.moodPreset.trim() : null;
  const localMode = f.localMode === 'restrict' || f.localMode === 'prioritize' ? f.localMode : 'off';
  const discovery =
    f.discovery === 'popular' || f.discovery === 'deep_cuts' ? f.discovery : 'balanced';
  const totalRounds = Math.min(
    LIMITS.maxRoundCount,
    Math.max(LIMITS.minRoundCount, Math.floor(Number(f.totalRounds)) || LIMITS.defaultRoundCount)
  );

  return {
    providers,
    includeFree: Boolean(f.includeFree),
    includeRent: Boolean(f.includeRent),
    maxRuntime,
    decades,
    watchlistIds,
    moodPreset,
    localMode,
    discovery,
    totalRounds,
  };
}

export function createRoom({ code, now, filters = {} }) {
  return {
    code,
    createdAt: now,
    lastActivityAt: now,
    phase: PHASES.LOBBY,
    hostId: null,
    players: {},
    playerOrder: [],
    filters: sanitizeFilters(filters),
    totalRounds: sanitizeFilters(filters).totalRounds,
    poolSize: 0,
    consensusMode: CONSENSUS_MODES.NASH,
    excludedMovieIds: [],
    startedAt: null,
    consensusAt: null,
  };
}

// --- Helpers -----------------------------------------------------------------

export function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITS.nameMaxLength)
    .trim();
}

function uniqueName(name, players) {
  const taken = new Set(Object.values(players).map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = `${name.slice(0, LIMITS.nameMaxLength - suffix.length)}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

function connectedIds(state) {
  return state.playerOrder.filter((id) => state.players[id]?.connected);
}

function electHost(state) {
  const current = state.players[state.hostId];
  if (current?.connected) return state.hostId;
  return connectedIds(state)[0] ?? state.playerOrder[0] ?? null;
}

function everyoneConnectedFinished(state) {
  const ids = connectedIds(state);
  return ids.length > 0 && ids.every((id) => state.players[id]?.finished);
}

const ok = (state, result) => ({ state, result });
const fail = (state, error) => ({ state, error });

// --- Reducer -----------------------------------------------------------------

export function reduce(state, event) {
  const { now } = event;
  const touch = (next) => ({ ...next, lastActivityAt: now });

  switch (event.type) {
    case 'join': {
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS) {
        return fail(state, ERRORS.GAME_IN_PROGRESS);
      }
      if (state.playerOrder.length >= LIMITS.maxPlayers) return fail(state, ERRORS.ROOM_FULL);
      const cleaned = sanitizeName(event.name);
      if (!cleaned) return fail(state, ERRORS.INVALID_NAME);

      const player = {
        id: event.playerId,
        name: uniqueName(cleaned, state.players),
        connected: true,
        joinedAt: now,
        roundsDone: 0,
        finished: false,
      };
      const next = {
        ...state,
        players: { ...state.players, [player.id]: player },
        playerOrder: [...state.playerOrder, player.id],
      };
      return ok(touch({ ...next, hostId: electHost(next) }), { player });
    }

    case 'disconnect':
    case 'reconnect': {
      const player = state.players[event.playerId];
      if (!player) return fail(state, ERRORS.UNKNOWN_PLAYER);
      let next = {
        ...state,
        players: {
          ...state.players,
          [player.id]: { ...player, connected: event.type === 'reconnect' },
        },
      };
      next = { ...next, hostId: electHost(next) };
      // If a disconnect leaves only finished players connected, compute consensus now.
      if (next.phase === PHASES.CALIBRATING && everyoneConnectedFinished(next)) {
        next = { ...next, phase: PHASES.CONSENSUS, consensusAt: now };
      }
      return ok(touch(next));
    }

    case 'remove': {
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      const players = { ...state.players };
      delete players[event.playerId];
      let next = {
        ...state,
        players,
        playerOrder: state.playerOrder.filter((id) => id !== event.playerId),
      };
      next = { ...next, hostId: electHost(next) };
      if (next.phase === PHASES.CALIBRATING && everyoneConnectedFinished(next)) {
        next = { ...next, phase: PHASES.CONSENSUS, consensusAt: now };
      }
      return ok(touch(next));
    }

    case 'set_filters': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      const filters = sanitizeFilters({ ...state.filters, ...(event.filters || {}) });
      return ok(touch({ ...state, filters, totalRounds: filters.totalRounds }));
    }

    case 'merge_watchlist': {
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      const incoming = Array.isArray(event.ids)
        ? event.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      const existing = state.filters.watchlistIds || [];
      const merged = [...new Set([...existing, ...incoming])];
      const added = merged.length - existing.length;
      const filters = { ...state.filters, watchlistIds: merged };
      return ok(touch({ ...state, filters }), { added, totalWatchlist: merged.length });
    }

    case 'start': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      if (!Number.isFinite(event.poolSize) || event.poolSize < 2) {
        return fail(state, ERRORS.EMPTY_POOL);
      }
      const totalRounds = Math.max(1, Math.min(LIMITS.maxRoundCount, event.totalRounds || state.totalRounds));
      const players = Object.fromEntries(
        Object.entries(state.players).map(([id, p]) => [
          id,
          { ...p, roundsDone: 0, finished: false },
        ])
      );
      return ok(
        touch({
          ...state,
          phase: PHASES.CALIBRATING,
          players,
          totalRounds,
          poolSize: event.poolSize,
          excludedMovieIds: [],
          startedAt: now,
          consensusAt: null,
        })
      );
    }

    case 'vote_progress': {
      if (state.phase !== PHASES.CALIBRATING) return fail(state, ERRORS.WRONG_PHASE);
      const player = state.players[event.playerId];
      if (!player) return fail(state, ERRORS.UNKNOWN_PLAYER);
      if (player.finished) return fail(state, ERRORS.ALREADY_FINISHED);

      const roundsDone = Math.min(state.totalRounds, Number(event.roundsDone) || player.roundsDone + 1);
      const finished = Boolean(event.finished) || roundsDone >= state.totalRounds;
      let next = {
        ...state,
        players: {
          ...state.players,
          [player.id]: { ...player, roundsDone, finished },
        },
      };
      if (everyoneConnectedFinished(next)) {
        next = { ...next, phase: PHASES.CONSENSUS, consensusAt: now };
      }
      return ok(touch(next), { roundsDone, finished, enteredConsensus: next.phase === PHASES.CONSENSUS });
    }

    case 'undo_vote': {
      if (state.phase !== PHASES.CALIBRATING) return fail(state, ERRORS.WRONG_PHASE);
      const player = state.players[event.playerId];
      if (!player) return fail(state, ERRORS.UNKNOWN_PLAYER);
      if (player.roundsDone <= 0) return fail(state, ERRORS.BAD_REQUEST);
      const roundsDone = Math.max(
        0,
        Number.isFinite(Number(event.roundsDone)) ? Number(event.roundsDone) : player.roundsDone - 1
      );
      const next = {
        ...state,
        players: {
          ...state.players,
          [player.id]: { ...player, roundsDone, finished: false },
        },
      };
      return ok(touch(next), { roundsDone });
    }

    case 'compute_now': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.CALIBRATING) return fail(state, ERRORS.WRONG_PHASE);
      return ok(touch({ ...state, phase: PHASES.CONSENSUS, consensusAt: now }));
    }

    case 'set_consensus_mode': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.CONSENSUS) return fail(state, ERRORS.WRONG_PHASE);
      if (!VALID_CONSENSUS_MODES.has(event.mode)) return fail(state, ERRORS.BAD_REQUEST);
      if (state.consensusMode === event.mode) return ok(state);
      return ok(touch({ ...state, consensusMode: event.mode }));
    }

    case 'exclude_movie': {
      if (state.phase !== PHASES.CONSENSUS) return fail(state, ERRORS.WRONG_PHASE);
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      const movieId = Number(event.movieId);
      if (!Number.isInteger(movieId) || movieId <= 0) return fail(state, ERRORS.BAD_REQUEST);
      if (state.excludedMovieIds.includes(movieId)) return ok(state);
      return ok(touch({ ...state, excludedMovieIds: [...state.excludedMovieIds, movieId] }));
    }

    default:
      return fail(state, ERRORS.BAD_REQUEST);
  }
}

export function toPublicState(state, viewerId, { now, calibration = null, consensus = null } = {}) {
  return {
    code: state.code,
    phase: state.phase,
    hostId: state.hostId,
    you: viewerId,
    serverNow: now,
    filters: state.filters,
    totalRounds: state.totalRounds,
    poolSize: state.poolSize,
    consensusMode: state.consensusMode,
    players: state.playerOrder.map((id) => {
      const p = state.players[id];
      return {
        id,
        name: p.name,
        connected: p.connected,
        isHost: id === state.hostId,
        roundsDone: p.roundsDone,
        finished: p.finished,
      };
    }),
    calibration: state.phase === PHASES.CALIBRATING ? calibration : null,
    consensus: state.phase === PHASES.CONSENSUS ? consensus : null,
  };
}
