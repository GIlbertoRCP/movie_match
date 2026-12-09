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
    roomMode: 'calibration', // 'calibration' | 'showdown'
    hostId: null,
    players: {},
    playerOrder: [],
    filters: sanitizeFilters(filters),
    dealbreakers: {}, // playerId -> { noGenre?, maxRuntime?, minYear? } (kept anonymous in public state)
    totalRounds: sanitizeFilters(filters).totalRounds,
    poolSize: 0,
    consensusMode: CONSENSUS_MODES.NASH,
    spotlightPlayerId: null,
    finalistVotes: {}, // playerId -> { vetoId?, boostId? }
    showdown: null, // { films, roundFilms, matchIndex, stageSize, matchNumber, totalMatches, votes, lastReveal, champion }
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

function advanceShowdownMatch(state, votes, now, tieBreakWinnerId = null) {
  const sd = state.showdown;
  const filmA = sd.roundFilms[sd.matchIndex * 2];
  const filmB = sd.roundFilms[sd.matchIndex * 2 + 1];
  let countA = 0;
  let countB = 0;
  for (const fid of Object.values(votes || {})) {
    if (fid === filmA.id) countA++;
    else if (fid === filmB.id) countB++;
  }
  let winner = filmA;
  let loser = filmB;
  let tied = false;
  if (countB > countA) {
    winner = filmB;
    loser = filmA;
  } else if (countA === countB) {
    tied = true;
    if (tieBreakWinnerId === filmB.id) {
      winner = filmB;
      loser = filmA;
    } else if (tieBreakWinnerId !== filmA.id) {
      // Deterministic tie-breaker: host vote if present, else higher acclaim
      const hostVote = votes?.[state.hostId];
      if (hostVote === filmB.id || (hostVote !== filmA.id && (filmB.voteAverage || 0) > (filmA.voteAverage || 0))) {
        winner = filmB;
        loser = filmA;
      }
    }
  }

  const nextRoundWinners = [...(sd.nextRoundWinners || []), winner];
  const history = [
    ...(sd.history || []),
    {
      stageSize: sd.stageSize,
      matchNumber: sd.matchNumber,
      winner,
      loser,
      votesA: countA,
      votesB: countB,
      tied,
    },
  ];

  const isStageComplete = nextRoundWinners.length >= sd.stageSize;
  if (isStageComplete && nextRoundWinners.length === 1) {
    return ok(
      {
        ...state,
        lastActivityAt: now,
        showdown: {
          ...sd,
          nextRoundWinners,
          votes: {},
          history,
          champion: winner,
        },
      },
      { advanced: true, champion: winner }
    );
  }

  const nextShowdown = isStageComplete
    ? {
        ...sd,
        roundFilms: nextRoundWinners,
        nextRoundWinners: [],
        matchIndex: 0,
        stageSize: Math.floor(nextRoundWinners.length / 2),
        matchNumber: sd.matchNumber + 1,
        votes: {},
        history,
        champion: null,
      }
    : {
        ...sd,
        nextRoundWinners,
        matchIndex: sd.matchIndex + 1,
        matchNumber: sd.matchNumber + 1,
        votes: {},
        history,
        champion: null,
      };

  return ok({ ...state, lastActivityAt: now, showdown: nextShowdown }, { advanced: true, champion: null });
}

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
      const dealbreakers = { ...state.dealbreakers };
      delete dealbreakers[event.playerId];
      const finalistVotes = { ...state.finalistVotes };
      delete finalistVotes[event.playerId];
      let next = {
        ...state,
        players,
        dealbreakers,
        finalistVotes,
        spotlightPlayerId: state.spotlightPlayerId === event.playerId ? null : state.spotlightPlayerId,
        playerOrder: state.playerOrder.filter((id) => id !== event.playerId),
      };
      next = { ...next, hostId: electHost(next) };
      if (next.phase === PHASES.CALIBRATING && everyoneConnectedFinished(next)) {
        next = { ...next, phase: PHASES.CONSENSUS, consensusAt: now };
      }
      return ok(touch(next));
    }

    case 'set_dealbreaker': {
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      const raw = event.dealbreaker && typeof event.dealbreaker === 'object' ? event.dealbreaker : null;
      const dealbreakers = { ...state.dealbreakers };
      if (!raw || (!raw.noGenre && !raw.maxRuntime && !raw.minYear)) {
        delete dealbreakers[event.playerId];
      } else {
        dealbreakers[event.playerId] = {
          noGenre: typeof raw.noGenre === 'string' && raw.noGenre.trim() ? raw.noGenre.trim() : null,
          maxRuntime:
            raw.maxRuntime && Number.isFinite(Number(raw.maxRuntime))
              ? Math.max(75, Math.min(240, Math.floor(Number(raw.maxRuntime))))
              : null,
          minYear:
            raw.minYear && Number.isFinite(Number(raw.minYear))
              ? Math.max(1950, Math.min(2025, Math.floor(Number(raw.minYear))))
              : null,
        };
      }
      return ok(touch({ ...state, dealbreakers }));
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
      if (state.phase !== PHASES.LOBBY && state.phase !== PHASES.CONSENSUS && state.phase !== PHASES.SHOWDOWN) {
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
          roomMode: 'calibration',
          players,
          totalRounds,
          poolSize: event.poolSize,
          spotlightPlayerId: null,
          finalistVotes: {},
          showdown: null,
          excludedMovieIds: [],
          startedAt: now,
          consensusAt: null,
        })
      );
    }

    case 'start_showdown': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (!Array.isArray(event.films) || event.films.length < 4) {
        return fail(state, ERRORS.EMPTY_POOL);
      }
      const films = event.films.slice(0, event.films.length >= 8 ? 8 : 4);
      return ok(
        touch({
          ...state,
          phase: PHASES.SHOWDOWN,
          roomMode: 'showdown',
          poolSize: event.poolSize || films.length,
          showdown: {
            films,
            roundFilms: films,
            nextRoundWinners: [],
            matchIndex: 0,
            stageSize: Math.floor(films.length / 2),
            matchNumber: 1,
            totalMatches: films.length - 1,
            votes: {},
            history: [],
            champion: null,
          },
          startedAt: now,
          consensusAt: null,
        })
      );
    }

    case 'bracket_vote': {
      if (state.phase !== PHASES.SHOWDOWN || !state.showdown || state.showdown.champion) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      const sd = state.showdown;
      const filmA = sd.roundFilms[sd.matchIndex * 2];
      const filmB = sd.roundFilms[sd.matchIndex * 2 + 1];
      const fid = Number(event.filmId);
      if (!filmA || !filmB || (fid !== filmA.id && fid !== filmB.id)) {
        return fail(state, ERRORS.BAD_REQUEST);
      }
      const votes = { ...sd.votes, [event.playerId]: fid };
      const connected = connectedIds(state);
      const allVoted = connected.length > 0 && connected.every((id) => votes[id] != null);

      if (!allVoted) {
        return ok(touch({ ...state, showdown: { ...sd, votes } }), { advanced: false });
      }
      return advanceShowdownMatch(state, votes, now, event.tieBreakWinnerId);
    }

    case 'bracket_advance': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.SHOWDOWN || !state.showdown || state.showdown.champion) {
        return fail(state, ERRORS.WRONG_PHASE);
      }
      return advanceShowdownMatch(state, state.showdown.votes, now, event.tieBreakWinnerId);
    }

    case 'set_spotlight': {
      if (event.playerId !== state.hostId) return fail(state, ERRORS.NOT_HOST);
      if (state.phase !== PHASES.CONSENSUS) return fail(state, ERRORS.WRONG_PHASE);
      const targetId = event.targetPlayerId && state.players[event.targetPlayerId] ? event.targetPlayerId : null;
      const nextSpotlight = state.spotlightPlayerId === targetId ? null : targetId;
      return ok(touch({ ...state, spotlightPlayerId: nextSpotlight }));
    }

    case 'set_finalist_vote': {
      if (state.phase !== PHASES.CONSENSUS) return fail(state, ERRORS.WRONG_PHASE);
      if (!state.players[event.playerId]) return fail(state, ERRORS.UNKNOWN_PLAYER);
      const prev = state.finalistVotes[event.playerId] || {};
      const nextEntry = { ...prev };
      if ('vetoId' in event) {
        const vid = event.vetoId != null ? Number(event.vetoId) : null;
        nextEntry.vetoId = Number.isInteger(vid) && vid > 0 ? vid : null;
      }
      if ('boostId' in event) {
        const bid = event.boostId != null ? Number(event.boostId) : null;
        nextEntry.boostId = Number.isInteger(bid) && bid > 0 ? bid : null;
      }
      return ok(
        touch({
          ...state,
          finalistVotes: { ...state.finalistVotes, [event.playerId]: nextEntry },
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
  const dealbreakerEntries = Object.values(state.dealbreakers || {});
  const anonymousDealbreakers = [];
  const bannedGenres = [...new Set(dealbreakerEntries.map((d) => d.noGenre).filter(Boolean))];
  for (const g of bannedGenres) anonymousDealbreakers.push(`No ${g}`);
  const tightestRuntime = dealbreakerEntries
    .map((d) => d.maxRuntime)
    .filter((n) => Number.isFinite(n))
    .reduce((acc, n) => (acc == null ? n : Math.min(acc, n)), null);
  if (tightestRuntime) anonymousDealbreakers.push(`≤ ${tightestRuntime}m`);
  const newestMinYear = dealbreakerEntries
    .map((d) => d.minYear)
    .filter((n) => Number.isFinite(n))
    .reduce((acc, n) => (acc == null ? n : Math.max(acc, n)), null);
  if (newestMinYear) anonymousDealbreakers.push(`${newestMinYear}+`);

  let publicShowdown = null;
  if (state.phase === PHASES.SHOWDOWN && state.showdown) {
    const sd = state.showdown;
    const filmA = sd.champion ? null : sd.roundFilms[sd.matchIndex * 2] || null;
    const filmB = sd.champion ? null : sd.roundFilms[sd.matchIndex * 2 + 1] || null;
    publicShowdown = {
      stageSize: sd.stageSize,
      matchIndex: sd.matchIndex,
      matchNumber: sd.matchNumber,
      totalMatches: sd.totalMatches,
      pair: filmA && filmB ? [filmA, filmB] : null,
      votedPlayerIds: Object.keys(sd.votes || {}),
      myVote: viewerId ? sd.votes?.[viewerId] ?? null : null,
      history: sd.history || [],
      champion: sd.champion || null,
    };
  }

  return {
    code: state.code,
    phase: state.phase,
    roomMode: state.roomMode || 'calibration',
    hostId: state.hostId,
    you: viewerId,
    serverNow: now,
    filters: state.filters,
    dealbreakerCount: dealbreakerEntries.length,
    anonymousDealbreakers,
    myDealbreaker: viewerId ? state.dealbreakers?.[viewerId] ?? null : null,
    spotlightPlayerId: state.spotlightPlayerId || null,
    myFinalistVote: viewerId ? state.finalistVotes?.[viewerId] ?? null : null,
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
    showdown: publicShowdown,
    consensus: state.phase === PHASES.CONSENSUS ? consensus : null,
  };
}
