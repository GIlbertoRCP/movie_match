import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as createClient } from 'socket.io-client';
import { createGameServer } from '../app.js';
import { createAccountStore } from '../db/accountStore.js';

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 4_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    function onEvent(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, onEvent);
        resolve(payload);
      }
    }
    socket.on(event, onEvent);
  });
}

describe('Accounts, Cloud Sync, Friends Graph & Live 1-Click Invites', () => {
  let server;
  let baseUrl;
  let clients = [];

  beforeEach(async () => {
    clients = [];
    server = createGameServer({
      accountStore: createAccountStore({ databaseUrl: null, filePath: null }), // isolated in-memory
      sessionSecret: 'test-session-secret-1234567890',
      logger: { error: () => {}, info: () => {} },
    });
    await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = server.httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    await server.close();
  });

  async function api(path, { method = 'GET', token = null, body = null } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, data: await res.json() };
  }

  async function connectSocket(token) {
    const socket = createClient(baseUrl, { transports: ['websocket'] });
    clients.push(socket);
    await waitForEvent(socket, 'connect');
    const idAck = await socket.emitWithAck('auth:identify', { token });
    expect(idAck.ok).toBe(true);
    expect(idAck.identified).toBe(true);
    return socket;
  }

  it('registers & logs in users securely with scrypt, migrates local data, builds friendship, blends tastes, and sends a live 1-click room invite', async () => {
    const cfg = await api('/api/auth/config');
    expect(cfg.status).toBe(200);
    expect(cfg.data.method).toBe('password');

    // Weak password is rejected
    const weak = await api('/api/auth/register', {
      method: 'POST',
      body: { name: 'Gilberto', email: 'gilberto@test.local', password: 'short' },
    });
    expect(weak.status).toBe(400);
    expect(weak.data.error).toBe('weak_password');

    // Register User A with strong password + local Saved List & Diary migration
    const aLogin = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Gilberto',
        email: 'gilberto@test.local',
        password: 'CinemaPassword2026!',
        handle: 'gilberto',
        localData: {
          savedMovies: [
            { id: 496243, title: 'Parasite', year: 2019 },
            { id: 329865, title: 'Arrival', year: 2016 },
          ],
          diary: [{ id: 496243, title: 'Parasite', year: 2019, rating: 'loved' }],
        },
      },
    });
    expect(aLogin.status).toBe(201);
    expect(aLogin.data.user.handle).toBe('gilberto');
    expect(aLogin.data.user.passwordHash).toBeUndefined();
    expect(aLogin.data.user.data.savedMovies).toHaveLength(2);
    expect(aLogin.data.user.fingerprint).toHaveLength(6);

    // Duplicate email rejected with 409
    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: { name: 'Other', email: 'GILBERTO@test.local', password: 'AnotherPassword99!' },
    });
    expect(dup.status).toBe(409);

    // Wrong password rejected with generic 401
    const wrongPw = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'gilberto@test.local', password: 'WrongPassword999' },
    });
    expect(wrongPw.status).toBe(401);
    expect(wrongPw.data.error).toBe('invalid_credentials');

    // Valid login by @handle succeeds
    const handleLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: '@gilberto', password: 'CinemaPassword2026!' },
    });
    expect(handleLogin.status).toBe(200);
    expect(handleLogin.data.user.id).toBe(aLogin.data.user.id);

    // Change password requires correct current password and updates scrypt hash
    const badChange = await api('/api/auth/change-password', {
      method: 'POST',
      token: aLogin.data.token,
      body: { currentPassword: 'WrongPassword1', newPassword: 'NewCinemaPassword99!' },
    });
    expect(badChange.status).toBe(401);

    const okChange = await api('/api/auth/change-password', {
      method: 'POST',
      token: aLogin.data.token,
      body: { currentPassword: 'CinemaPassword2026!', newPassword: 'NewCinemaPassword99!' },
    });
    expect(okChange.status).toBe(200);
    // Old token is immediately revoked via tokenVersion bump
    const staleCheck = await api('/api/auth/me', { token: aLogin.data.token });
    expect(staleCheck.status).toBe(401);
    expect(staleCheck.data.error).toBe('session_revoked');

    // Fresh token returned by change-password remains valid
    aLogin.data.token = okChange.data.token;
    const relogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'gilberto@test.local', password: 'NewCinemaPassword99!' },
    });
    expect(relogin.status).toBe(200);

    // Register User B with overlapping saved movie (Arrival) & loved diary film
    const bLogin = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Maya',
        email: 'maya@test.local',
        password: 'MayaCinema2026!',
        handle: 'maya',
        localData: {
          savedMovies: [{ id: 329865, title: 'Arrival', year: 2016 }],
          diary: [{ id: 329865, title: 'Arrival', year: 2016, rating: 'loved' }],
        },
      },
    });
    expect(bLogin.status).toBe(201);

    // User A edits handle & reinforces rolling taste vector
    const patched = await api('/api/auth/profile', {
      method: 'PATCH',
      token: aLogin.data.token,
      body: {
        handle: 'gilberto_cinema',
        reinforceMovieIds: [496243, 329865],
      },
    });
    expect(patched.status).toBe(200);
    expect(patched.data.user.handle).toBe('gilberto_cinema');

    // Search & send friend request from A -> B, then B accepts
    const search = await api('/api/friends/search?q=may', { token: aLogin.data.token });
    expect(search.data.results[0].handle).toBe('maya');

    const reqSent = await api('/api/friends/request', {
      method: 'POST',
      token: aLogin.data.token,
      body: { handle: 'maya' },
    });
    expect(reqSent.status).toBe(200);
    expect(reqSent.data.status).toBe('pending');

    const bFriendsBefore = await api('/api/friends', { token: bLogin.data.token });
    expect(bFriendsBefore.data.incomingRequests).toHaveLength(1);

    const accepted = await api('/api/friends/respond', {
      method: 'POST',
      token: bLogin.data.token,
      body: { requesterId: aLogin.data.user.id, accept: true },
    });
    expect(accepted.status).toBe(200);

    // Connect both sockets -> live presence + shared saved movie + compatibility %
    const [sockA, sockB] = await Promise.all([
      connectSocket(aLogin.data.token),
      connectSocket(bLogin.data.token),
    ]);

    const aFriends = await api('/api/friends', { token: aLogin.data.token });
    expect(aFriends.data.friends).toHaveLength(1);
    const mayaCard = aFriends.data.friends[0];
    expect(mayaCard.online).toBe(true);
    expect(mayaCard.compatibilityPct).toBeGreaterThan(20);
    expect(mayaCard.sharedSavedMovies.map((m) => m.id)).toContain(329865);

    // Zero-round Instant Taste Overlap between A & B
    const overlap = await api(`/api/friends/${bLogin.data.user.id}/quick-overlap`, {
      method: 'POST',
      token: aLogin.data.token,
      body: {},
    });
    expect(overlap.status).toBe(200);
    expect(overlap.data.recommendations).toHaveLength(3);
    expect(overlap.data.chemistry.playerFingerprints).toHaveLength(2);

    // Multi-Friend Cinema Blend endpoint with shared watchlist detection + fairness mode
    const blend = await api('/api/friends/blend', {
      method: 'POST',
      token: aLogin.data.token,
      body: { friendIds: [bLogin.data.user.id], mode: 'egalitarian', k: 5 },
    });
    expect(blend.status).toBe(200);
    expect(blend.data.mode).toBe('egalitarian');
    expect(blend.data.participants).toHaveLength(2);
    expect(blend.data.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(blend.data.sharedSaved.map((s) => s.movie.id)).toContain(329865);

    // User A creates a Watch Party room and fires a live 1-click invite to Maya over Socket.io!
    const createdRoom = await sockA.emitWithAck('room:create', { name: 'Gilberto' });
    expect(createdRoom.ok).toBe(true);

    const invitePromise = waitForEvent(sockB, 'invite:received');
    const invAck = await sockA.emitWithAck('room:inviteFriend', { friendId: bLogin.data.user.id });
    expect(invAck.ok).toBe(true);
    expect(invAck.delivered).toBe(true);

    const receivedInvite = await invitePromise;
    expect(receivedInvite.roomCode).toBe(createdRoom.code);
    expect(receivedInvite.fromUser.handle).toBe('gilberto_cinema');
  });
});
