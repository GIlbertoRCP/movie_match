// Solo REST API routes for MovieMatch v2:
//   POST /api/solo/start       -> starts a calibration session, returns Round 1 pair
//   POST /api/solo/vote        -> submits A/B/Neither vote, returns next pair or Top 3
//   POST /api/solo/action      -> mark_seen or not_tonight (instant reroll)
//   POST /api/watchlist/parse  -> parses Letterboxd CSV or pasted title list
//   GET  /api/providers        -> supported watch providers, presets, local media status
//   GET  /api/catalog/status   -> catalog size, model, dim

import express from 'express';
import crypto from 'crypto';
import {
  applyPairwiseUpdate,
  computeTasteSignal,
  createCalibrationSession,
  DEFAULT_TOTAL_ROUNDS,
  extendCalibrationSession,
  findSimilarMovies,
  getPublicPair,
  recommendTopK,
  recordVote,
  selectBracketFilms,
  undoLastVote,
} from '../engine/preference.js';
import { applyAxisSteer, findDoubleFeature } from '../engine/axes.js';
import { buildNebulaProjection } from '../engine/nebula.js';
import { MOOD_PRESETS, dotFlat, sharesFranchise, toPublicMovie } from '../engine/vectorStore.js';
import { resolveWatchlist } from '../engine/watchlist.js';

const SESSION_TTL_MS = 30 * 60 * 1_000;
const MAX_SESSIONS = 2_000;

export const DECADE_OPTIONS = ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];

export function createSoloRouter({ store, localMedia = null, clock = () => Date.now() }) {
  const router = express.Router();
  const sessions = new Map();

  function sweepSessions() {
    const cutoff = clock() - SESSION_TTL_MS;
    for (const [id, entry] of sessions) {
      if (entry.lastActiveAt < cutoff) sessions.delete(id);
    }
    if (sessions.size > MAX_SESSIONS) {
      const oldest = [...sessions.entries()]
        .sort((a, b) => a[1].lastActiveAt - b[1].lastActiveAt)
        .slice(0, sessions.size - MAX_SESSIONS);
      for (const [id] of oldest) sessions.delete(id);
    }
  }

  const sweeper = setInterval(sweepSessions, 5 * 60 * 1_000);
  sweeper.unref?.();

  async function enrichFilterWithLocalMedia(filter = {}) {
    if (!localMedia?.enabled || !filter.localMode || filter.localMode === 'off') {
      return filter;
    }
    try {
      const { ids } = await localMedia.getOwnedIds(store);
      return { ...filter, localOwnedIds: ids };
    } catch {
      return filter;
    }
  }

  router.get('/catalog/status', (req, res) => {
    res.json({
      count: store.count,
      dim: store.dim,
      model: store.model,
      region: store.region,
      builtAt: store.builtAt,
      localMedia: {
        enabled: Boolean(localMedia?.enabled),
        provider: localMedia?.provider ?? null,
      },
    });
  });

  // Instant fuzzy catalog search (<2ms) for "Start from a film you love".
  router.get('/catalog/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = Math.min(10, Math.max(1, Number(req.query.limit) || 6));
    res.json({ results: store.searchCatalog(q, limit) });
  });

  // 3D PCA Taste Nebula projection of the full BGE-small catalog (cached after first compute).
  let cachedNebula = null;
  router.get('/catalog/nebula', (req, res) => {
    if (!cachedNebula) {
      cachedNebula = buildNebulaProjection(store);
    }
    res.set('Cache-Control', 'public, max-age=300');
    res.json(cachedNebula);
  });

  // Curated 32-film flagship lineup for the Curved 3D IMAX Poster Vault.
  // Balanced evenly across all 7 moods with franchise deduplication and multi-mood tags.
  let cachedVault = null;
  router.get('/catalog/vault', (req, res) => {
    if (!cachedVault) {
      const target = 32;
      const picked = [];
      const pickedIds = new Set();
      const moodPools = MOOD_PRESETS.map((preset) => ({
        preset,
        vec: store.getMoodVector(preset.id),
        candidates: store.getMoodShowcaseMovies(preset.id, 10),
      }));

      // Round-robin pick across all 7 moods so the cylinder has rich visual rhythm
      let round = 0;
      while (picked.length < target && round < 10) {
        let addedAny = false;
        for (const mp of moodPools) {
          if (picked.length >= target) break;
          const cand = mp.candidates[round];
          if (!cand || !cand.posterPath || pickedIds.has(cand.id)) continue;
          if (picked.some((p) => sharesFranchise(p.movie, cand))) continue;
          pickedIds.add(cand.id);
          picked.push({ movie: cand, primaryMood: mp.preset.id });
          addedAny = true;
        }
        if (!addedAny && round > 5) break;
        round++;
      }

      // Fill any remaining slots with highest-fame distinct flagship films
      if (picked.length < target) {
        const ordered = store.movies
          .map((m, idx) => ({ m, score: store.fameScores[idx] }))
          .filter(({ m }) => m.posterPath && !pickedIds.has(m.id))
          .sort((a, b) => b.score - a.score);
        for (const { m } of ordered) {
          if (picked.length >= target) break;
          if (picked.some((p) => sharesFranchise(p.movie, m))) continue;
          pickedIds.add(m.id);
          picked.push({ movie: m, primaryMood: 'prestige' });
        }
      }

      const films = picked.map(({ movie, primaryMood }) => {
        const idx = store.getIndexById(movie.id);
        const moodIds = new Set([primaryMood]);
        if (idx >= 0) {
          const scoredMoods = moodPools
            .filter((mp) => mp.vec)
            .map((mp) => {
              let sim = dotFlat(store.vectors, idx * store.dim, mp.vec, store.dim);
              if (mp.preset.id === 'international' && movie.language && movie.language !== 'en') {
                sim += 0.16;
              }
              return { id: mp.preset.id, sim };
            })
            .sort((a, b) => b.sim - a.sim);
          for (const sm of scoredMoods.slice(0, 2)) {
            if (sm.sim > 0.12) moodIds.add(sm.id);
          }
          if (movie.language && movie.language !== 'en') moodIds.add('international');
        }
        return {
          ...toPublicMovie(movie),
          primaryMood,
          moodIds: [...moodIds],
        };
      });

      cachedVault = {
        count: films.length,
        catalogCount: store.count,
        films,
      };
    }
    res.set('Cache-Control', 'public, max-age=300');
    res.json(cachedVault);
  });

  // Curated poster showcase for the HomeScreen cinema triptych (optionally tailored to a mood).
  router.get('/catalog/showcase', (req, res) => {
    const limit = Math.min(12, Math.max(3, Number(req.query.limit) || 9));
    const mood = typeof req.query.mood === 'string' && req.query.mood ? req.query.mood : null;

    if (mood) {
      const moodMovies = store.getMoodShowcaseMovies(mood, limit);
      if (moodMovies.length >= 3) {
        return res.json({ mood, films: moodMovies.map((m) => toPublicMovie(m)) });
      }
    }

    const seenGenres = new Set();
    const picks = [];

    const ordered = store.movies
      .map((m, idx) => ({ m, score: store.fameScores[idx] }))
      .filter(({ m }) => m.posterPath && (m.voteAverage ?? 0) >= 7.5)
      .sort((a, b) => b.score - a.score);

    for (const { m } of ordered) {
      if (picks.length >= limit) break;
      const primary = m.genres?.[0] || 'Film';
      if (seenGenres.has(primary) && picks.length < 6) continue;
      seenGenres.add(primary);
      picks.push(toPublicMovie(m));
    }
    res.json({ mood: null, films: picks });
  });

  router.get('/providers', (req, res) => {
    res.json({
      region: String(req.query.region || store.region || 'US').toUpperCase(),
      providers: store.getSupportedProviders(),
      decades: DECADE_OPTIONS,
      moodPresets: MOOD_PRESETS.map(({ id, label, shortTag, description }) => ({
        id,
        label,
        shortTag,
        description,
        previewPosters: store
          .getMoodShowcaseMovies(id, 2)
          .map((m) => toPublicMovie(m).posterUrl)
          .filter(Boolean),
      })),
      localMedia: {
        enabled: Boolean(localMedia?.enabled),
        provider: localMedia?.provider ?? null,
      },
      catalogCount: store.count,
    });
  });

  router.post('/watchlist/parse', (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    if (!text.trim()) {
      return res.status(400).json({ error: 'Provide a Letterboxd CSV or list of movie titles.' });
    }
    const resolved = resolveWatchlist(store, text);
    res.json(resolved);
  });

  // Instant live pool preview (<1ms) as the user toggles streaming/runtime/era/watchlist filters.
  router.post('/solo/count', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const rawFilter = body.filters && typeof body.filters === 'object' ? body.filters : {};
      const filter = await enrichFilterWithLocalMedia(rawFilter);
      const moodPreset = typeof body.moodPreset === 'string' && body.moodPreset ? body.moodPreset : null;
      const seenSet = new Set(Array.isArray(body.seenIds) ? body.seenIds.map(Number) : []);
      const effectiveFilter = {
        ...filter,
        internationalOnly: filter.internationalOnly || moodPreset === 'international',
      };
      const indices = store.filterIndices(effectiveFilter, seenSet);
      res.json({ poolSize: indices.length, totalCatalog: store.count });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.post('/solo/start', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const rawFilter = body.filters && typeof body.filters === 'object' ? body.filters : {};
      const filter = await enrichFilterWithLocalMedia(rawFilter);
      const moodPreset = typeof body.moodPreset === 'string' && body.moodPreset ? body.moodPreset : null;
      const seedMovieId = body.seedMovieId != null && Number.isFinite(Number(body.seedMovieId)) ? Number(body.seedMovieId) : null;
      const likedHistoryIds = Array.isArray(body.likedHistoryIds) ? body.likedHistoryIds : [];
      const totalRounds = Number(body.totalRounds) || DEFAULT_TOTAL_ROUNDS;
      const seenIds = Array.isArray(body.seenIds) ? body.seenIds : [];

      const session = createCalibrationSession(store, {
        filter,
        moodPreset,
        seedMovieId,
        likedHistoryIds,
        totalRounds,
        seenIds,
      });

      if (session.candidateIndices.length === 0) {
        return res.status(422).json({
          error: 'empty_pool',
          message: 'No movies match these filters. Try relaxing a provider, runtime, or decade filter.',
          poolSize: 0,
        });
      }

      const sessionId = crypto.randomBytes(16).toString('base64url');
      sessions.set(sessionId, { session, lastActiveAt: clock() });
      if (sessions.size > MAX_SESSIONS) sweepSessions();

      if (session.done) {
        const recommendations = recommendTopK(store, session, 3);
        return res.json({
          sessionId,
          poolSize: session.candidateIndices.length,
          totalRounds: session.totalRounds,
          round: session.round,
          done: true,
          pair: null,
          tasteSignal: computeTasteSignal(store, session),
          recommendations,
        });
      }

      return res.json({
        sessionId,
        poolSize: session.candidateIndices.length,
        totalRounds: session.totalRounds,
        round: session.round,
        calibrationStage: session.round <= session.params.coarseRounds ? 'coarse' : 'fine',
        canUndo: false,
        done: false,
        tasteSignal: computeTasteSignal(store, session),
        pair: getPublicPair(store, session),
      });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.post('/solo/vote', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!entry) {
      return res.status(404).json({ error: 'session_not_found', message: 'Calibration session expired. Start a fresh run.' });
    }

    entry.lastActiveAt = clock();
    const { session } = entry;

    try {
      recordVote(store, session, {
        winnerId: body.winnerId != null ? Number(body.winnerId) : null,
        loserId: body.loserId != null ? Number(body.loserId) : null,
        neither: Boolean(body.neither),
      });
    } catch (err) {
      return res.status(400).json({ error: 'invalid_vote', message: err.message });
    }

    if (session.done) {
      const recommendations = recommendTopK(store, session, 3);
      return res.json({
        sessionId: body.sessionId,
        done: true,
        round: session.round,
        totalRounds: session.totalRounds,
        poolSize: session.candidateIndices.length,
        pair: null,
        tasteSignal: computeTasteSignal(store, session),
        recommendations,
      });
    }

    return res.json({
      sessionId: body.sessionId,
      done: false,
      round: session.round,
      totalRounds: session.totalRounds,
      calibrationStage: session.round <= session.params.coarseRounds ? 'coarse' : 'fine',
      canUndo: session.votes.length > 0,
      poolSize: session.candidateIndices.length,
      tasteSignal: computeTasteSignal(store, session),
      pair: getPublicPair(store, session),
    });
  });

  router.post('/solo/undo', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!entry) {
      return res.status(404).json({ error: 'session_not_found', message: 'Calibration session expired.' });
    }
    entry.lastActiveAt = clock();
    const { session } = entry;
    const undone = undoLastVote(store, session);
    if (!undone) {
      return res.status(400).json({ error: 'nothing_to_undo', message: 'Already at Round 1.' });
    }
    return res.json({
      sessionId: body.sessionId,
      done: false,
      round: session.round,
      totalRounds: session.totalRounds,
      calibrationStage: session.round <= session.params.coarseRounds ? 'coarse' : 'fine',
      canUndo: session.votes.length > 0,
      poolSize: session.candidateIndices.length,
      tasteSignal: computeTasteSignal(store, session),
      pair: getPublicPair(store, session),
    });
  });

  router.post('/solo/action', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!entry) {
      return res.status(404).json({ error: 'session_not_found', message: 'Calibration session expired.' });
    }
    const movieId = Number(body.movieId);
    const action = body.action;
    if (!Number.isFinite(movieId) || (action !== 'mark_seen' && action !== 'not_tonight')) {
      return res.status(400).json({ error: 'bad_request', message: 'Invalid action or movieId.' });
    }

    entry.lastActiveAt = clock();
    const { session } = entry;

    if (action === 'mark_seen') {
      session.seenIds.add(movieId);
    } else if (action === 'not_tonight') {
      session.rejectedIds.add(movieId);
      const vec = store.getVectorById(movieId);
      if (vec) {
        // Gentle negative nudge away from a "not tonight" reroll.
        applyPairwiseUpdate(session.u, vec, vec, {
          outcome: 'neither',
          neitherEta: 0.08,
          lambda: 0.01,
        });
      }
    }

    const recommendations = recommendTopK(store, session, 3);
    return res.json({
      sessionId: body.sessionId,
      recommendations,
    });
  });

  // Instant "More like this" nearest-neighbor pivot (<2ms in-memory cosine search).
  router.post('/solo/similar', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const movieId = Number(body.movieId);
      if (!Number.isFinite(movieId)) {
        return res.status(400).json({ error: 'bad_request', message: 'Valid movieId required.' });
      }
      const rawFilter = body.filters && typeof body.filters === 'object' ? body.filters : {};
      const filter = await enrichFilterWithLocalMedia(rawFilter);
      const seenSet = new Set(Array.isArray(body.seenIds) ? body.seenIds.map(Number) : []);
      const recommendations = findSimilarMovies(store, {
        movieId,
        filter,
        excludedIds: seenSet,
        k: 3,
      });
      if (!recommendations) {
        return res.status(404).json({ error: 'movie_not_found', message: 'Film not found in catalog.' });
      }
      const seed = store.getMovieById(movieId);
      return res.json({
        seedTitle: seed?.title ?? null,
        recommendations,
      });
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  // Interactive post-results vector steering along any of the 6 semantic pole axes.
  router.post('/solo/steer', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!entry) {
      return res.status(404).json({ error: 'session_not_found', message: 'Calibration session expired.' });
    }
    entry.lastActiveAt = clock();
    const { session } = entry;
    const applied = applyAxisSteer(session.u, store.axes, {
      axisId: body.axisId,
      direction: Number(body.direction) >= 0 ? 1 : -1,
    });
    if (!applied) {
      return res.status(400).json({ error: 'bad_request', message: 'Unknown steering axis.' });
    }
    session.steerHistory.push(applied);
    const recommendations = recommendTopK(store, session, 3);
    return res.json({
      sessionId: body.sessionId,
      applied,
      steerHistory: session.steerHistory,
      tasteSignal: computeTasteSignal(store, session),
      recommendations,
    });
  });

  // Extends a completed solo calibration into 3 more Laplace-BALD rounds.
  router.post('/solo/extend', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!entry) {
      return res.status(404).json({ error: 'session_not_found', message: 'Calibration session expired.' });
    }
    entry.lastActiveAt = clock();
    const { session } = entry;
    extendCalibrationSession(store, session, Number(body.extraRounds) || 3);
    if (session.done) {
      return res.json({
        sessionId: body.sessionId,
        done: true,
        round: session.round,
        totalRounds: session.totalRounds,
        poolSize: session.candidateIndices.length,
        tasteSignal: computeTasteSignal(store, session),
        recommendations: recommendTopK(store, session, 3),
      });
    }
    return res.json({
      sessionId: body.sessionId,
      done: false,
      round: session.round,
      totalRounds: session.totalRounds,
      calibrationStage: 'fine',
      canUndo: session.votes.length > 0,
      poolSize: session.candidateIndices.length,
      tasteSignal: computeTasteSignal(store, session),
      pair: getPublicPair(store, session),
    });
  });

  // Complementary Double-Feature pairing for a selected film.
  router.post('/solo/double-feature', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const movieId = Number(body.movieId);
      if (!Number.isFinite(movieId)) {
        return res.status(400).json({ error: 'bad_request', message: 'Valid movieId required.' });
      }
      const rawFilter = body.filters && typeof body.filters === 'object' ? body.filters : {};
      const filter = await enrichFilterWithLocalMedia(rawFilter);
      const seenSet = new Set(Array.isArray(body.seenIds) ? body.seenIds.map(Number) : []);
      const pairing = findDoubleFeature(store, { movieId, filter, excludedIds: seenSet });
      if (!pairing) {
        return res.status(404).json({ error: 'not_found', message: 'Could not find a companion film.' });
      }
      return res.json(pairing);
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  // Cinema Showdown: selects 8 diverse films for an animated elimination tournament.
  router.post('/solo/bracket', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const rawFilter = body.filters && typeof body.filters === 'object' ? body.filters : {};
      const filter = await enrichFilterWithLocalMedia(rawFilter);
      const moodPreset = typeof body.moodPreset === 'string' && body.moodPreset ? body.moodPreset : null;
      const seenIds = Array.isArray(body.seenIds) ? body.seenIds : [];
      const result = selectBracketFilms(store, { filter, moodPreset, seenIds, size: 8 });
      if (result.films.length < 4) {
        return res.status(422).json({
          error: 'empty_pool',
          message: 'Need at least 4 matching films to run a Cinema Showdown bracket.',
          poolSize: result.poolSize,
        });
      }
      return res.json(result);
    } catch (err) {
      res.status(400).json({ error: 'bad_request', message: err.message });
    }
  });

  router.close = () => {
    clearInterval(sweeper);
    sessions.clear();
  };

  return router;
}
