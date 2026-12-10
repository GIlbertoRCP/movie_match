// Async 48-Hour Watch Party Links ("Send a Link, Watch Friday") for MovieMatch v2.
//
// Friends don't need to be online at the same minute:
//   POST /api/party/create          -> creates a 48h party code + shared filters
//   GET  /api/party/:code           -> live participants, converging Top 3, and Group Chemistry
//   POST /api/party/:code/start     -> starts an async participant's solo calibration tailored to the party
//   POST /api/party/:code/vote      -> advances calibration; on final vote persists vector into the party

import crypto from 'crypto';
import express from 'express';
import {
  computeTasteSignal,
  createCalibrationSession,
  getPublicPair,
  recordVote,
  undoLastVote,
} from '../engine/preference.js';
import { computeConsensus, computeGroupChemistry, CONSENSUS_MODES, VALID_CONSENSUS_MODES } from '../engine/consensus.js';
import { sanitizeFilters, sanitizeName } from '../game/room.js';

const PARTY_TTL_MS = 48 * 60 * 60 * 1_000;
const MAX_PARTIES = 300;
const WORDS = ['NOIR', 'REEL', 'FILM', 'LENS', 'TAPE', 'NEON', 'GOLD', 'DUSK', 'WAVE', 'ECHO'];

function makePartyCode(existing) {
  for (let i = 0; i < 200; i++) {
    const word = WORDS[Math.floor(Math.random() * WORDS.length)];
    const num = String(10 + Math.floor(Math.random() * 89));
    const code = `${word}-${num}`;
    if (!existing.has(code)) return code;
  }
  return `FILM-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function createPartyRouter({ store, clock = () => Date.now() }) {
  const router = express.Router();
  const parties = new Map(); // code -> { code, title, hostName, filters, createdAt, expiresAt, participants: Map<id, ...>, activeSessions: Map<sid, ...>, mode }

  function sweep() {
    const now = clock();
    for (const [code, p] of parties) {
      if (p.expiresAt < now) parties.delete(code);
    }
    if (parties.size > MAX_PARTIES) {
      const oldest = [...parties.values()].sort((a, b) => a.createdAt - b.createdAt);
      for (const p of oldest.slice(0, parties.size - MAX_PARTIES)) {
        parties.delete(p.code);
      }
    }
  }

  const sweeper = setInterval(sweep, 15 * 60 * 1_000);
  sweeper.unref?.();

  function normalizeCode(raw) {
    return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  }

  function buildPartySnapshot(party) {
    const participants = [...party.participants.values()];
    const candidateIndices = store.filterIndices({
      ...party.filters,
      internationalOnly: party.filters.moodPreset === 'international',
    });

    const recommendations =
      participants.length > 0
        ? computeConsensus(store, {
            players: participants,
            candidateIndices,
            mode: party.mode || CONSENSUS_MODES.NASH,
            discovery: party.filters.discovery || 'balanced',
            k: 3,
          })
        : [];

    const chemistry = computeGroupChemistry(store, participants);

    return {
      code: party.code,
      title: party.title,
      hostName: party.hostName,
      filters: party.filters,
      mode: party.mode || CONSENSUS_MODES.NASH,
      poolSize: candidateIndices.length,
      createdAt: party.createdAt,
      expiresAt: party.expiresAt,
      participants: participants.map((p) => ({
        id: p.id,
        name: p.name,
        submittedAt: p.submittedAt,
      })),
      recommendations,
      chemistry,
    };
  }

  router.post('/party/create', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const hostName = sanitizeName(body.hostName || 'Host') || 'Host';
    const title = String(body.title || `${hostName}'s Movie Night`).trim().slice(0, 48) || 'Movie Night';
    const filters = sanitizeFilters(body.filters || {});
    const now = clock();
    const code = makePartyCode(parties);

    const party = {
      code,
      title,
      hostName,
      filters,
      mode: CONSENSUS_MODES.NASH,
      createdAt: now,
      expiresAt: now + PARTY_TTL_MS,
      participants: new Map(),
      activeSessions: new Map(),
    };
    parties.set(code, party);
    if (parties.size > MAX_PARTIES) sweep();

    res.json(buildPartySnapshot(party));
  });

  router.get('/party/:code', (req, res) => {
    const code = normalizeCode(req.params.code);
    const party = parties.get(code);
    if (!party || party.expiresAt < clock()) {
      return res.status(404).json({ error: 'party_not_found', message: 'Async watch party not found or expired.' });
    }
    res.json(buildPartySnapshot(party));
  });

  router.post('/party/:code/mode', (req, res) => {
    const code = normalizeCode(req.params.code);
    const party = parties.get(code);
    if (!party) return res.status(404).json({ error: 'party_not_found' });
    const mode = req.body?.mode;
    if (!VALID_CONSENSUS_MODES.has(mode)) {
      return res.status(400).json({ error: 'bad_request', message: 'Invalid consensus mode.' });
    }
    party.mode = mode;
    res.json(buildPartySnapshot(party));
  });

  router.post('/party/:code/start', (req, res) => {
    const code = normalizeCode(req.params.code);
    const party = parties.get(code);
    if (!party || party.expiresAt < clock()) {
      return res.status(404).json({ error: 'party_not_found', message: 'Watch party not found.' });
    }
    const name = sanitizeName(req.body?.name || '');
    if (!name) return res.status(400).json({ error: 'invalid_name', message: 'Enter your name to calibrate.' });

    const session = createCalibrationSession(store, {
      filter: {
        ...party.filters,
        internationalOnly: party.filters.moodPreset === 'international',
      },
      moodPreset: party.filters.moodPreset,
      totalRounds: party.filters.totalRounds || 6,
    });

    if (session.candidateIndices.length < 2) {
      return res.status(422).json({ error: 'empty_pool', message: 'Party pool has fewer than 2 matching films.' });
    }

    const sessionId = crypto.randomBytes(12).toString('base64url');
    party.activeSessions.set(sessionId, { name, session });

    res.json({
      sessionId,
      round: session.round,
      totalRounds: session.totalRounds,
      poolSize: session.candidateIndices.length,
      calibrationStage: 'coarse',
      canUndo: false,
      done: false,
      tasteSignal: computeTasteSignal(store, session),
      pair: getPublicPair(store, session),
    });
  });

  router.post('/party/:code/vote', (req, res) => {
    const code = normalizeCode(req.params.code);
    const party = parties.get(code);
    if (!party) return res.status(404).json({ error: 'party_not_found' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const entry = typeof body.sessionId === 'string' ? party.activeSessions.get(body.sessionId) : null;
    if (!entry) return res.status(404).json({ error: 'session_not_found' });

    try {
      recordVote(store, entry.session, {
        winnerId: body.winnerId != null ? Number(body.winnerId) : null,
        loserId: body.loserId != null ? Number(body.loserId) : null,
        neither: Boolean(body.neither),
      });
    } catch (err) {
      return res.status(400).json({ error: 'invalid_vote', message: err.message });
    }

    if (entry.session.done) {
      const pid = crypto.randomUUID();
      party.participants.set(pid, {
        id: pid,
        name: entry.name,
        u: new Float32Array(entry.session.u),
        votes: entry.session.votes,
        seenIds: entry.session.seenIds,
        rejectedIds: entry.session.rejectedIds,
        submittedAt: clock(),
      });
      party.activeSessions.delete(body.sessionId);
      return res.json({
        done: true,
        party: buildPartySnapshot(party),
      });
    }

    res.json({
      sessionId: body.sessionId,
      done: false,
      round: entry.session.round,
      totalRounds: entry.session.totalRounds,
      poolSize: entry.session.candidateIndices.length,
      calibrationStage: entry.session.round <= entry.session.params.coarseRounds ? 'coarse' : 'fine',
      canUndo: entry.session.votes.length > 0,
      tasteSignal: computeTasteSignal(store, entry.session),
      pair: getPublicPair(store, entry.session),
    });
  });

  router.post('/party/:code/undo', (req, res) => {
    const code = normalizeCode(req.params.code);
    const party = parties.get(code);
    if (!party) return res.status(404).json({ error: 'party_not_found' });
    const entry = typeof req.body?.sessionId === 'string' ? party.activeSessions.get(req.body.sessionId) : null;
    if (!entry) return res.status(404).json({ error: 'session_not_found' });
    if (!undoLastVote(store, entry.session)) {
      return res.status(400).json({ error: 'nothing_to_undo' });
    }
    res.json({
      sessionId: req.body.sessionId,
      done: false,
      round: entry.session.round,
      totalRounds: entry.session.totalRounds,
      poolSize: entry.session.candidateIndices.length,
      calibrationStage: entry.session.round <= entry.session.params.coarseRounds ? 'coarse' : 'fine',
      canUndo: entry.session.votes.length > 0,
      tasteSignal: computeTasteSignal(store, entry.session),
      pair: getPublicPair(store, entry.session),
    });
  });

  router.close = () => {
    clearInterval(sweeper);
    parties.clear();
  };

  return router;
}
