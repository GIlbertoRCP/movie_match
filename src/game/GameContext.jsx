// Client-side multiplayer room state (Socket.io) for MovieMatch v2.
// Only used when a user opts into "Watch with someone" or opens a ?room=CODE link.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { BACKEND_URL } from '../config';
import { GameContext } from './useGame';
import { useAuth } from '../context/auth';

const SESSION_KEY = 'movie-match:v2-session';
const ACK_TIMEOUT_MS = 8_000;

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSession(session) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable: reconnects within this tab still work.
  }
}

function setRoomInUrl(code) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}

export function GameProvider({ children }) {
  const { token, refreshFriends } = useAuth();
  const socketRef = useRef(null);
  const sessionRef = useRef(readSession());
  const tokenRef = useRef(token);
  const [room, setRoom] = useState(null);
  const [connected, setConnected] = useState(false);
  const [resuming, setResuming] = useState(Boolean(sessionRef.current));
  const [notice, setNotice] = useState(null);
  const [incomingInvite, setIncomingInvite] = useState(null);

  useEffect(() => {
    tokenRef.current = token;
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit('auth:identify', { token: token || null }, () => {});
    }
  }, [token]);

  const applyState = useCallback((state) => {
    if (!state) return;
    setRoom(state);
  }, []);

  const applyConsensus = useCallback((consensus) => {
    if (!consensus) return;
    setRoom((prev) =>
      prev
        ? {
            ...prev,
            phase: 'consensus',
            consensusMode: consensus.mode,
            consensus,
          }
        : prev
    );
  }, []);

  const forgetSession = useCallback((code = null) => {
    sessionRef.current = null;
    writeSession(null);
    setRoom(null);
    setRoomInUrl(null);
    if (code) setNotice(code);
  }, []);

  const call = useCallback((event, payload = {}) => {
    const socket = socketRef.current;
    if (!socket) return Promise.resolve({ ok: false, error: 'offline' });
    return socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck(event, payload)
      .catch(() => ({ ok: false, error: 'offline' }));
  }, []);

  const resume = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    setResuming(true);
    const reply = await call('room:resume', { code: session.code, token: session.token });
    setResuming(false);
    if (reply.ok) applyState(reply.state);
    else if (reply.error !== 'offline') forgetSession(reply.error);
  }, [applyState, call, forgetSession]);

  useEffect(() => {
    const socket = io(BACKEND_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      if (tokenRef.current) {
        socket.emit('auth:identify', { token: tokenRef.current }, () => {});
      }
      resume();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setResuming(false));
    socket.on('room:state', applyState);
    socket.on('room:consensus', applyConsensus);
    socket.on('session:replaced', () => forgetSession('replaced'));
    socket.on('invite:received', (payload) => setIncomingInvite(payload));
    socket.on('friends:update', () => refreshFriends());
    return () => socket.disconnect();
  }, [applyConsensus, applyState, forgetSession, refreshFriends, resume]);

  const enterRoom = useCallback(
    (reply, name) => {
      sessionRef.current = { code: reply.code, token: reply.token, name };
      writeSession(sessionRef.current);
      setRoomInUrl(reply.code);
      setNotice(null);
      applyState(reply.state);
    },
    [applyState]
  );

  const actions = useMemo(
    () => ({
      async createRoom(name, filters) {
        const reply = await call('room:create', { name, filters });
        if (reply.ok) enterRoom(reply, name);
        return reply;
      },
      async joinRoom(code, name) {
        const reply = await call('room:join', { code, name });
        if (reply.ok) enterRoom(reply, name);
        return reply;
      },
      setRoomFilters: (filters) => call('room:filters', { filters }),
      mergeRoomWatchlist: ({ text, ids }) => call('room:watchlist', { text, ids }),
      setDealbreaker: (dealbreaker) => call('room:dealbreaker', { dealbreaker }),
      startCalibration: (opts = {}) => call('room:start', opts),
      submitRoomVote: ({ winnerId, loserId, neither = false }) =>
        call('room:vote', { winnerId, loserId, neither }),
      undoRoomVote: () => call('room:undo', {}),
      computeNow: () => call('room:compute', {}),
      setConsensusMode: (mode) => call('room:consensusMode', { mode }),
      setSpotlight: (playerId) => call('room:spotlight', { playerId }),
      setFinalistVote: ({ vetoId, boostId }) => call('room:finalistVote', { vetoId, boostId }),
      submitBracketVote: (filmId) => call('room:bracketVote', { filmId }),
      advanceBracket: () => call('room:bracketAdvance', {}),
      async spectateRoom(code) {
        const reply = await call('room:spectate', { code });
        if (reply.ok) applyState(reply.state);
        return reply;
      },
      inviteFriend: (friendId) => call('room:inviteFriend', { friendId }),
      dismissInvite: () => setIncomingInvite(null),
      excludeRoomMovie: (movieId, action = 'not_tonight') =>
        call('room:action', { action, movieId }),
      async leave() {
        await call('room:leave');
        forgetSession();
      },
      dismissNotice: () => setNotice(null),
    }),
    [applyState, call, enterRoom, forgetSession]
  );

  const value = useMemo(
    () => ({
      room,
      me: room?.players.find((p) => p.id === room.you) ?? null,
      connected,
      resuming,
      notice,
      incomingInvite,
      savedName: sessionRef.current?.name ?? '',
      ...actions,
    }),
    [room, connected, resuming, notice, incomingInvite, actions]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
