// Socket.io protocol for MovieMatch v2 multiplayer consensus rooms.
//
// Client -> server (every event takes an ack callback receiving `{ ok: true, ... }`
// or `{ ok: false, error }`):
//   room:create        { name, filters? }                 -> { code, playerId, token, state }
//   room:join          { code, name }                     -> { code, playerId, token, state }
//   room:resume        { code, token }                    -> { code, playerId, state }
//   room:leave         {}                                 -> {}
//   room:filters       { filters }                        -> {}
//   room:start         { totalRounds?, filters? }         -> {}
//   room:vote          { winnerId?, loserId?, neither? }  -> { roundsDone, finished, enteredConsensus }
//   room:compute       {}                                 -> {}
//   room:consensusMode { mode }                           -> {}
//   room:action        { action, movieId }                -> {}
//
// Server -> client:
//   room:state         tailored public room state for this player
//   room:consensus     emitted when consensus is computed or re-ranked
//   session:replaced   this seat was resumed from another tab/device
//
// Identity rule: room code and playerId live in socket.data after create/join/resume.

import { GameError, normalizeRoomCode } from './manager.js';
import { ERRORS } from './constants.js';

const DEFAULT_VOTE_RATE = { max: 8, windowMs: 3_000 };

function createRateLimiter({ max, windowMs }, clock) {
  let stamps = [];
  return () => {
    const now = clock();
    stamps = stamps.filter((at) => now - at < windowMs);
    if (stamps.length >= max) return false;
    stamps.push(now);
    return true;
  };
}

export function registerGameHandlers(
  io,
  manager,
  { voteRate = DEFAULT_VOTE_RATE, clock = () => Date.now(), logger = console } = {}
) {
  const activeSocketByPlayer = new Map();

  function broadcastRoom(code) {
    const socketIds = io.sockets.adapter.rooms.get(code);
    if (!socketIds) return;
    for (const id of socketIds) {
      const socket = io.sockets.sockets.get(id);
      if (socket?.data.playerId) {
        socket.emit('room:state', manager.getPublicState(code, socket.data.playerId));
      } else if (socket?.data.spectating === code) {
        socket.emit('room:state', manager.getPublicState(code, null));
      }
    }
  }

  function broadcastConsensus(code, consensus) {
    if (!consensus) return;
    io.to(code).emit('room:consensus', consensus);
  }

  function bindSocket(socket, code, playerId) {
    const previousId = activeSocketByPlayer.get(playerId);
    if (previousId && previousId !== socket.id) {
      const previous = io.sockets.sockets.get(previousId);
      if (previous) {
        previous.data = {};
        previous.leave(code);
        previous.emit('session:replaced');
      }
    }
    socket.data = { code, playerId };
    socket.join(code);
    activeSocketByPlayer.set(playerId, socket.id);
  }

  function unbindSocket(socket) {
    const { code, playerId } = socket.data;
    if (code) socket.leave(code);
    if (playerId && activeSocketByPlayer.get(playerId) === socket.id) {
      activeSocketByPlayer.delete(playerId);
    }
    socket.data = {};
  }

  function handle(socket, event, fn) {
    socket.on(event, async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const body = payload && typeof payload === 'object' ? payload : {};
        reply({ ok: true, ...((await fn(body)) ?? {}) });
      } catch (error) {
        if (error instanceof GameError) {
          reply({ ok: false, error: error.code });
        } else {
          logger.error(`[socket] ${event} failed:`, error);
          reply({ ok: false, error: ERRORS.BAD_REQUEST });
        }
      }
    });
  }

  const requireRoom = (socket) => {
    const { code, playerId } = socket.data;
    if (!code || !playerId || !manager.hasRoom(code)) throw new GameError(ERRORS.NOT_IN_ROOM);
    return { code, playerId };
  };

  const leaveCurrentRoom = (socket) => {
    const { code, playerId } = socket.data;
    if (!code) return;
    unbindSocket(socket);
    manager.leave(code, playerId);
  };

  io.on('connection', (socket) => {
    socket.data = {};
    const allowVote = createRateLimiter(voteRate, clock);

    handle(socket, 'room:create', ({ name, filters }) => {
      leaveCurrentRoom(socket);
      const { code, playerId, token } = manager.createRoom(name, filters);
      bindSocket(socket, code, playerId);
      return { code, playerId, token, state: manager.getPublicState(code, playerId) };
    });

    handle(socket, 'room:join', ({ code, name }) => {
      const target = normalizeRoomCode(code);
      if (socket.data.code === target) throw new GameError(ERRORS.BAD_REQUEST);
      const joined = manager.joinRoom(target, name);
      leaveCurrentRoom(socket);
      bindSocket(socket, joined.code, joined.playerId);
      broadcastRoom(joined.code);
      return { ...joined, state: manager.getPublicState(joined.code, joined.playerId) };
    });

    handle(socket, 'room:resume', ({ code, token }) => {
      const resumed = manager.resume(code, token);
      if (socket.data.playerId !== resumed.playerId) leaveCurrentRoom(socket);
      bindSocket(socket, resumed.code, resumed.playerId);
      broadcastRoom(resumed.code);
      return { ...resumed, state: manager.getPublicState(resumed.code, resumed.playerId) };
    });

    handle(socket, 'room:leave', () => {
      leaveCurrentRoom(socket);
    });

    handle(socket, 'room:filters', ({ filters }) => {
      const { code, playerId } = requireRoom(socket);
      manager.setFilters(code, playerId, filters);
    });

    handle(socket, 'room:watchlist', ({ text, ids }) => {
      const { code, playerId } = requireRoom(socket);
      return manager.mergeWatchlist(code, playerId, { text, ids });
    });

    handle(socket, 'room:start', async ({ totalRounds, filters, roomMode }) => {
      const { code, playerId } = requireRoom(socket);
      await manager.startCalibration(code, playerId, { totalRounds, filters, roomMode });
    });

    handle(socket, 'room:dealbreaker', ({ dealbreaker }) => {
      const { code, playerId } = requireRoom(socket);
      manager.setDealbreaker(code, playerId, dealbreaker);
    });

    handle(socket, 'room:spotlight', ({ playerId: targetPlayerId }) => {
      const { code, playerId } = requireRoom(socket);
      manager.setSpotlight(code, playerId, targetPlayerId);
    });

    handle(socket, 'room:finalistVote', ({ vetoId, boostId }) => {
      const { code, playerId } = requireRoom(socket);
      manager.setFinalistVote(code, playerId, { vetoId, boostId });
    });

    handle(socket, 'room:bracketVote', ({ filmId }) => {
      const { code, playerId } = requireRoom(socket);
      if (!allowVote()) throw new GameError(ERRORS.RATE_LIMITED);
      return manager.bracketVote(code, playerId, filmId);
    });

    handle(socket, 'room:bracketAdvance', () => {
      const { code, playerId } = requireRoom(socket);
      return manager.bracketAdvance(code, playerId);
    });

    // Big-Screen TV read-only spectator mode (?tv=CODE)
    handle(socket, 'room:spectate', ({ code }) => {
      const target = normalizeRoomCode(code);
      if (!target || !manager.hasRoom(target)) throw new GameError(ERRORS.ROOM_NOT_FOUND);
      if (socket.data.spectating && socket.data.spectating !== target) {
        socket.leave(socket.data.spectating);
      }
      socket.data.spectating = target;
      socket.join(target);
      return { code: target, state: manager.getPublicState(target, null) };
    });

    handle(socket, 'room:vote', ({ winnerId, loserId, neither }) => {
      const { code, playerId } = requireRoom(socket);
      if (!allowVote()) throw new GameError(ERRORS.RATE_LIMITED);
      return manager.vote(code, playerId, { winnerId, loserId, neither });
    });

    handle(socket, 'room:undo', () => {
      const { code, playerId } = requireRoom(socket);
      return manager.undoVote(code, playerId);
    });

    handle(socket, 'room:compute', () => {
      const { code, playerId } = requireRoom(socket);
      manager.computeNow(code, playerId);
    });

    handle(socket, 'room:consensusMode', ({ mode }) => {
      const { code, playerId } = requireRoom(socket);
      manager.setConsensusMode(code, playerId, mode);
    });

    handle(socket, 'room:action', ({ movieId }) => {
      const { code, playerId } = requireRoom(socket);
      manager.excludeMovie(code, playerId, movieId);
    });

    socket.on('disconnect', () => {
      const { code, playerId } = socket.data;
      if (!code || activeSocketByPlayer.get(playerId) !== socket.id) return;
      activeSocketByPlayer.delete(playerId);
      manager.disconnect(code, playerId);
    });
  });

  return { broadcastRoom, broadcastConsensus };
}
