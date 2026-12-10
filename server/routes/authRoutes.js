// Google Sign-In, Cloud Profile Sync, and Friends Graph REST routes for MovieMatch v2.

import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import { extractBearerToken, signSessionToken, verifySessionToken } from '../auth/session.js';
import { l2Normalize } from '../engine/vectorStore.js';
import { projectTasteFingerprint } from '../engine/axes.js';
import { computeConsensus, computeGroupChemistry } from '../engine/consensus.js';

function toFloatVector(arr, dim) {
  if (!Array.isArray(arr) || arr.length !== dim) return null;
  const v = new Float32Array(dim);
  let normSq = 0;
  for (let i = 0; i < dim; i++) {
    const x = Number(arr[i]) || 0;
    v[i] = x;
    normSq += x * x;
  }
  return normSq > 1e-6 ? l2Normalize(v) : null;
}

// Reconstructs a user's rolling 384-dim long-term taste vector from their stored
// tasteVector blended gently with Loved Watch Diary films and recent programme picks.
export function deriveUserTasteVector(store, user) {
  const { dim } = store;
  const accum = new Float32Array(dim);
  let weight = 0;

  const stored = toFloatVector(user?.data?.tasteVector, dim);
  if (stored) {
    for (let d = 0; d < dim; d++) accum[d] += stored[d] * 2.5;
    weight += 2.5;
  }

  for (const entry of user?.data?.diary || []) {
    const v = store.getVectorById(Number(entry.id));
    if (!v) continue;
    const w = entry.rating === 'loved' ? 1.2 : entry.rating === 'liked' ? 0.5 : -0.35;
    for (let d = 0; d < dim; d++) accum[d] += v[d] * w;
    weight += Math.abs(w);
  }

  for (const prog of (user?.data?.programmes || []).slice(0, 6)) {
    const topPick = prog?.picks?.[0];
    if (!topPick) continue;
    const v = store.getVectorById(Number(topPick.id));
    if (!v) continue;
    for (let d = 0; d < dim; d++) accum[d] += v[d] * 0.7;
    weight += 0.7;
  }

  if (weight <= 0) {
    // Saved movies as gentle fallback signal
    for (const m of (user?.data?.savedMovies || []).slice(0, 8)) {
      const v = store.getVectorById(Number(m.id));
      if (!v) continue;
      for (let d = 0; d < dim; d++) accum[d] += v[d] * 0.4;
      weight += 0.4;
    }
  }

  return weight > 0 ? l2Normalize(accum) : null;
}

function similarityPctBetween(uA, uB) {
  if (!uA || !uB || uA.length !== uB.length) return null;
  let dot = 0;
  for (let i = 0; i < uA.length; i++) dot += uA[i] * uB[i];
  return Math.min(99, Math.max(22, Math.round(56 + 43 * Math.tanh(dot * 1.45))));
}

function toPublicSelf(store, user) {
  const vec = deriveUserTasteVector(store, user);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    handle: user.handle,
    avatarUrl: user.avatarUrl,
    data: {
      savedMovies: user.data?.savedMovies || [],
      seenIds: user.data?.seenIds || [],
      diary: user.data?.diary || [],
      programmes: user.data?.programmes || [],
      providers: user.data?.providers || [],
      region: user.data?.region || 'US',
      useDiaryPrior: user.data?.useDiaryPrior ?? true,
    },
    fingerprint: vec ? projectTasteFingerprint(vec, store.axes) : null,
    createdAt: user.createdAt,
  };
}

function toPublicFriend(store, me, other, isOnline) {
  const myVec = deriveUserTasteVector(store, me);
  const theirVec = deriveUserTasteVector(store, other);
  const mySavedSet = new Set((me.data?.savedMovies || []).map((m) => Number(m.id)));
  const sharedSavedMovies = (other.data?.savedMovies || []).filter((m) =>
    mySavedSet.has(Number(m.id))
  );

  return {
    id: other.id,
    name: other.name,
    handle: other.handle,
    avatarUrl: other.avatarUrl,
    online: Boolean(isOnline),
    compatibilityPct: similarityPctBetween(myVec, theirVec),
    fingerprint: theirVec ? projectTasteFingerprint(theirVec, store.axes) : null,
    sharedSavedMovies,
    savedCount: (other.data?.savedMovies || []).length,
    diaryCount: (other.data?.diary || []).length,
  };
}

export function createAuthRouter({
  store,
  accountStore,
  googleClientId = process.env.GOOGLE_CLIENT_ID || null,
  sessionSecret = process.env.SESSION_SECRET || null,
  allowDevAuth = !process.env.GOOGLE_CLIENT_ID && process.env.NODE_ENV !== 'production',
  isUserOnline = () => false,
  notifyUser = () => {},
}) {
  const router = express.Router();
  const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;

  async function requireAuth(req, res, next) {
    const token = extractBearerToken(req);
    const claims = verifySessionToken(token, { secret: sessionSecret });
    if (!claims?.uid) {
      return res.status(401).json({ error: 'unauthorized', message: 'Sign in to access your Screening Room & Friends.' });
    }
    const user = await accountStore.getUserById(claims.uid);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized', message: 'Session expired. Please sign in again.' });
    }
    req.user = user;
    next();
  }

  function issueAuthResponse(res, user) {
    const token = signSessionToken({ uid: user.id, handle: user.handle }, { secret: sessionSecret });
    res.cookie?.('mm_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return res.json({
      token,
      user: toPublicSelf(store, user),
    });
  }

  // Auth feature discovery for the frontend.
  router.get('/auth/config', (req, res) => {
    res.json({
      googleClientId: googleClientId || null,
      devAuthEnabled: Boolean(allowDevAuth),
      storageMode: accountStore.mode,
    });
  });

  // Real Google Identity Services (GIS) ID token verification & upsert.
  router.post('/auth/google', async (req, res) => {
    try {
      if (!googleClient || !googleClientId) {
        return res.status(503).json({
          error: 'google_not_configured',
          message: 'Set GOOGLE_CLIENT_ID on the server to enable Google Sign-In.',
        });
      }
      const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
      if (!credential) {
        return res.status(400).json({ error: 'bad_request', message: 'Missing Google ID token.' });
      }
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub) {
        return res.status(401).json({ error: 'invalid_token', message: 'Could not verify Google token.' });
      }
      const user = await accountStore.upsertGoogleUser({
        googleSub: payload.sub,
        email: payload.email || null,
        name: payload.name || payload.given_name || 'Cinephile',
        avatarUrl: payload.picture || null,
        localData: req.body?.localData || null,
      });
      return issueAuthResponse(res, user);
    } catch (err) {
      return res.status(401).json({ error: 'invalid_token', message: err.message || 'Google authentication failed.' });
    }
  });

  // Local Dev Quick-Switch Sign-In (strictly disabled in production or when GOOGLE_CLIENT_ID is set).
  router.post('/auth/dev', async (req, res) => {
    if (!allowDevAuth) {
      return res.status(403).json({ error: 'dev_auth_disabled', message: 'Dev quick-sign-in is disabled.' });
    }
    try {
      const name = String(req.body?.name || '').trim().slice(0, 40);
      const email = String(req.body?.email || '').trim().toLowerCase();
      const handle = req.body?.handle ? String(req.body.handle).trim() : null;
      if (!name || !email) {
        return res.status(400).json({ error: 'bad_request', message: 'Name and email are required.' });
      }
      const user = await accountStore.upsertGoogleUser({
        googleSub: `dev:${email}`,
        email,
        name,
        avatarUrl: null,
        preferredHandle: handle,
        localData: req.body?.localData || null,
      });
      return issueAuthResponse(res, user);
    } catch (err) {
      return res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    res.json({ user: toPublicSelf(store, req.user) });
  });

  router.post('/auth/logout', (req, res) => {
    res.clearCookie?.('mm_session');
    res.json({ ok: true });
  });

  // Cloud Screening Room sync + editable @handle & display name + rolling Taste Vector update.
  router.patch('/auth/profile', requireAuth, async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const patch = {};
      if (typeof body.name === 'string') patch.name = body.name;
      if (typeof body.handle === 'string') patch.handle = body.handle;
      if (body.data && typeof body.data === 'object') {
        patch.data = { ...body.data };
      }

      // Optionally reinforce the user's rolling 384-dim taste vector from completed pick movie IDs.
      if (Array.isArray(body.reinforceMovieIds) && body.reinforceMovieIds.length > 0) {
        const cur = toFloatVector(req.user.data?.tasteVector, store.dim) || new Float32Array(store.dim);
        const sessions = Number(req.user.data?.tasteSessions || 0);
        const decay = sessions > 0 ? 0.78 : 0;
        const next = new Float32Array(store.dim);
        for (let d = 0; d < store.dim; d++) next[d] = cur[d] * decay;
        let added = 0;
        for (const id of body.reinforceMovieIds.slice(0, 3)) {
          const v = store.getVectorById(Number(id));
          if (!v) continue;
          const w = added === 0 ? 0.55 : 0.25;
          for (let d = 0; d < store.dim; d++) next[d] += v[d] * w;
          added++;
        }
        if (added > 0) {
          l2Normalize(next);
          patch.data = {
            ...(patch.data || {}),
            tasteVector: Array.from(next, (x) => Number(x.toFixed(5))),
            tasteSessions: sessions + 1,
          };
        }
      }

      const updated = await accountStore.updateUser(req.user.id, patch);
      res.json({ user: toPublicSelf(store, updated) });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  // --- Friends Graph API -----------------------------------------------------

  router.get('/friends', requireAuth, async (req, res) => {
    const { friends, incoming, outgoing } = await accountStore.listFriendsAndRequests(req.user.id);
    const enrichedFriends = friends
      .map((f) => toPublicFriend(store, req.user, f, isUserOnline(f.id)))
      .sort((a, b) => Number(b.online) - Number(a.online) || (b.compatibilityPct || 0) - (a.compatibilityPct || 0));

    res.json({
      friends: enrichedFriends,
      incomingRequests: incoming.map(({ user, createdAt }) => ({
        id: user.id,
        name: user.name,
        handle: user.handle,
        avatarUrl: user.avatarUrl,
        createdAt,
      })),
      outgoingRequests: outgoing.map(({ user, createdAt }) => ({
        id: user.id,
        name: user.name,
        handle: user.handle,
        avatarUrl: user.avatarUrl,
        createdAt,
      })),
    });
  });

  router.get('/friends/search', requireAuth, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const found = await accountStore.searchUsers(q, req.user.id, 8);
    res.json({
      results: found.map((u) => ({
        id: u.id,
        name: u.name,
        handle: u.handle,
        avatarUrl: u.avatarUrl,
        online: Boolean(isUserOnline(u.id)),
      })),
    });
  });

  router.post('/friends/request', requireAuth, async (req, res) => {
    try {
      let target = null;
      if (req.body?.userId) {
        target = await accountStore.getUserById(String(req.body.userId));
      } else if (req.body?.handle) {
        target = await accountStore.getUserByHandle(String(req.body.handle));
      }
      if (!target) {
        return res.status(404).json({ error: 'user_not_found', message: 'No user found with that @handle.' });
      }
      const rec = await accountStore.sendFriendRequest(req.user.id, target.id);
      notifyUser(target.id, 'friends:update', {
        kind: rec.status === 'accepted' ? 'accepted' : 'request',
        fromName: req.user.name,
        fromHandle: req.user.handle,
      });
      res.json({ status: rec.status, target: { id: target.id, name: target.name, handle: target.handle } });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.post('/friends/respond', requireAuth, async (req, res) => {
    try {
      const requesterId = String(req.body?.requesterId || '');
      const accept = Boolean(req.body?.accept);
      const result = await accountStore.respondFriendRequest(req.user.id, requesterId, accept);
      if (accept) {
        notifyUser(requesterId, 'friends:update', {
          kind: 'accepted',
          fromName: req.user.name,
          fromHandle: req.user.handle,
        });
      }
      res.json({ ok: true, accepted: accept, result });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.delete('/friends/:friendId', requireAuth, async (req, res) => {
    const friendId = String(req.params.friendId || '');
    await accountStore.removeFriend(req.user.id, friendId);
    res.json({ ok: true });
  });

  // Zero-Round Instant Taste Overlap between you and a friend using your long-term taste vectors!
  router.post('/friends/:friendId/quick-overlap', requireAuth, async (req, res) => {
    const friendId = String(req.params.friendId || '');
    const okFriend = await accountStore.areFriends(req.user.id, friendId);
    if (!okFriend) {
      return res.status(403).json({ error: 'not_friends', message: 'Add each other as friends first.' });
    }
    const friend = await accountStore.getUserById(friendId);
    if (!friend) return res.status(404).json({ error: 'user_not_found' });

    const myVec = deriveUserTasteVector(store, req.user);
    const friendVec = deriveUserTasteVector(store, friend);
    if (!myVec || !friendVec) {
      return res.status(422).json({
        error: 'needs_taste_signal',
        message: 'Both friends need at least one completed calibration, Loved diary film, or saved movie first.',
      });
    }

    const combinedSeen = new Set([
      ...(req.user.data?.seenIds || []),
      ...(friend.data?.seenIds || []),
    ]);
    const players = [
      { id: req.user.id, name: req.user.name, u: myVec, seenIds: combinedSeen },
      { id: friend.id, name: friend.name, u: friendVec, seenIds: combinedSeen },
    ];
    const candidateIndices = store.filterIndices(req.body?.filters || {}, combinedSeen);
    const recommendations = computeConsensus(store, {
      players,
      candidateIndices,
      excludedIds: combinedSeen,
      k: 3,
    });
    const chemistry = computeGroupChemistry(store, players);

    res.json({
      friend: { id: friend.id, name: friend.name, handle: friend.handle },
      recommendations,
      chemistry,
    });
  });

  // Multi-Friend Cinema Blend (2–6 people): merges long-term taste vectors + saved overlap
  // with tunable consensus rule (nash | egalitarian | wildcard) and optional mood gel filter!
  router.post('/friends/blend', requireAuth, async (req, res) => {
    const rawIds = Array.isArray(req.body?.friendIds) ? req.body.friendIds : [];
    const uniqueIds = [...new Set(rawIds.map(String).filter((id) => id && id !== req.user.id))].slice(0, 5);
    if (uniqueIds.length === 0) {
      return res.status(400).json({ error: 'bad_request', message: 'Select at least one friend to blend with.' });
    }

    const mode = ['nash', 'egalitarian', 'wildcard'].includes(req.body?.mode) ? req.body.mode : 'nash';
    const moodPreset = typeof req.body?.moodPreset === 'string' && req.body.moodPreset ? req.body.moodPreset : null;
    const moodVec = moodPreset ? store.getMoodVector(moodPreset) : null;
    const k = Math.max(3, Math.min(6, Number(req.body?.k) || 6));

    const participants = [req.user];
    for (const fid of uniqueIds) {
      const okFriend = await accountStore.areFriends(req.user.id, fid);
      if (!okFriend) {
        return res.status(403).json({ error: 'not_friends', message: 'You can only blend with accepted friends.' });
      }
      const friend = await accountStore.getUserById(fid);
      if (friend) participants.push(friend);
    }

    const combinedSeen = new Set();
    for (const u of participants) {
      for (const id of u.data?.seenIds || []) combinedSeen.add(Number(id));
    }

    const players = [];
    const missingTasteNames = [];
    for (const u of participants) {
      let vec = deriveUserTasteVector(store, u);
      if (!vec) {
        missingTasteNames.push(u.name);
        if (moodVec) {
          vec = new Float32Array(moodVec);
        } else {
          // Graceful fallback: popular catalog centroid so new friends can still preview a Blend.
          const fallback = new Float32Array(store.dim);
          const sample = store.filterIndices({}, combinedSeen).slice(0, 24);
          for (const idx of sample) {
            const v = store.getVector(idx);
            for (let d = 0; d < store.dim; d++) fallback[d] += v[d];
          }
          vec = l2Normalize(fallback);
        }
      } else if (moodVec) {
        const steered = new Float32Array(store.dim);
        for (let d = 0; d < store.dim; d++) steered[d] = vec[d] * 0.72 + moodVec[d] * 0.28;
        vec = l2Normalize(steered);
      }
      players.push({
        id: u.id,
        name: u.name,
        handle: u.handle,
        avatarUrl: u.avatarUrl || null,
        u: vec,
        seenIds: combinedSeen,
      });
    }

    // Shared saved watchlist movies across 2+ participants
    const savedMap = new Map();
    for (const u of participants) {
      const seenForUser = new Set();
      for (const m of u.data?.savedMovies || []) {
        const mid = Number(m?.id);
        if (!mid || seenForUser.has(mid)) continue;
        seenForUser.add(mid);
        const cur = savedMap.get(mid) || { movie: m, count: 0, by: [] };
        cur.count += 1;
        cur.by.push(u.name);
        savedMap.set(mid, cur);
      }
    }
    const sharedSaved = [...savedMap.values()]
      .filter((entry) => entry.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const candidateIndices = store.filterIndices(
      { ...(req.body?.filters || {}), moodPreset },
      combinedSeen
    );
    const recommendations = computeConsensus(store, {
      players,
      candidateIndices,
      excludedIds: combinedSeen,
      mode,
      k,
    });
    const chemistry = computeGroupChemistry(store, players);

    res.json({
      mode,
      moodPreset,
      participants: participants.map((u) => ({
        id: u.id,
        name: u.name,
        handle: u.handle,
        avatarUrl: u.avatarUrl || null,
      })),
      missingTasteNames,
      sharedSaved,
      recommendations,
      chemistry,
    });
  });

  return router;
}
