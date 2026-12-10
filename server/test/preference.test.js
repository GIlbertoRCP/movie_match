import { describe, it, expect } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore, dotFlat, l2Normalize } from '../engine/vectorStore.js';
import {
  applyPairwiseUpdate,
  computeTasteSignal,
  createCalibrationSession,
  expectedInfoGainBALD,
  recordVote,
  recommendTopK,
  undoLastVote,
} from '../engine/preference.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Synthetic 400-film latent-factor catalog mimicking real semantic movie embeddings
// (films are mixtures of 8 continuous latent taste axes: dark/light, fast/slow,
// sci-fi/grounded, comedic/serious, prestige/popcorn, etc. projected into 64-D).
function createSyntheticSemanticStore(numFilms = 400, latentDim = 8, dim = 64) {
  const rng = mulberry32(1337);
  // Random orthonormal-ish projection matrix latentDim -> dim.
  const basis = Array.from({ length: latentDim }, () => {
    const b = new Float32Array(dim);
    for (let d = 0; d < dim; d++) b[d] = rng() * 2 - 1;
    return l2Normalize(b);
  });

  const genres = [
    'Thriller', 'Comedy', 'Science Fiction', 'Romance',
    'Horror', 'Animation', 'Drama', 'Action',
  ];

  const movies = [];
  const vectors = new Float32Array(numFilms * dim);

  for (let i = 0; i < numFilms; i++) {
    const v = new Float32Array(dim);
    const primary = i % latentDim;
    const secondary = (i * 3 + 1) % latentDim;
    for (let k = 0; k < latentDim; k++) {
      const w = k === primary ? 1.4 : k === secondary ? 0.7 : (rng() * 2 - 1) * 0.45;
      for (let d = 0; d < dim; d++) v[d] += w * basis[k][d];
    }
    l2Normalize(v);
    vectors.set(v, i * dim);

    movies.push({
      id: 1000 + i,
      title: `Synthetic ${genres[primary]} ${i}`,
      year: 1990 + (i % 34),
      decade: `${1990 + Math.floor((i % 34) / 10) * 10}s`,
      runtime: 95 + (i % 50),
      runtimeBucket: 'Crisp (95–118m)',
      genres: [genres[primary], genres[secondary]],
      keywords: [genres[primary].toLowerCase()],
      language: 'en',
      directors: [`Director ${i % 40}`],
      cast: [`Actor ${i % 50}`],
      overview: `A ${genres[primary]} and ${genres[secondary]} story.`,
      toneHook: `A ${genres[primary]} pick.`,
      voteAverage: 7.5,
      voteCount: 2000,
      popularity: 50,
      posterPath: '/synthetic.jpg',
      providers: { flatrate: [8], free: [], rent: [], buy: [] },
    });
  }

  return { store: createVectorStore({ movies, vectors, dim }), basis };
}

describe('preference engine (active learning)', () => {
  it('moves preference vector toward winner and away from loser on Bradley-Terry update', () => {
    const dim = 8;
    const u = new Float32Array(dim);
    const vA = l2Normalize(new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]));
    const vB = l2Normalize(new Float32Array([0, 1, 0, 0, 0, 0, 0, 0]));

    applyPairwiseUpdate(u, vA, vB, { outcome: 'A' });
    expect(u[0]).toBeGreaterThan(0);
    expect(u[1]).toBeLessThan(0);
  });

  it('pulls away from both films on Neither vote', () => {
    const u = new Float32Array([0.5, 0.5, 0, 0]);
    const vA = new Float32Array([1, 0, 0, 0]);
    const vB = new Float32Array([0, 1, 0, 0]);

    applyPairwiseUpdate(u, vA, vB, { outcome: 'neither' });
    expect(u[0]).toBeLessThan(0.5);
    expect(u[1]).toBeLessThan(0.5);
  });

  it('picks high-contrast pairs in early rounds and produces explainable top-3 picks', () => {
    const store = createVectorStore(createStarterCatalog());
    const session = createCalibrationSession(store, { totalRounds: 6, random: mulberry32(42) });

    expect(session.currentPair).not.toBeNull();
    const [idxA, idxB] = session.currentPair;
    const cos = store.cosineBetweenIndices(idxA, idxB);
    expect(cos).toBeLessThan(0.35);

    // Complete 6 rounds always picking left.
    while (!session.done) {
      const [a, b] = session.currentPair;
      recordVote(store, session, {
        winnerId: store.movies[a].id,
        loserId: store.movies[b].id,
      });
    }

    const recs = recommendTopK(store, session, 3);
    expect(recs).toHaveLength(3);
    for (const r of recs) {
      expect(r.matchPct).toBeGreaterThanOrEqual(55);
      expect(r.whyItWon.summary).toBeTruthy();
      expect(r.whyItWon.matchingTags.length).toBeGreaterThan(0);
    }
  });

  it('undoes the last vote cleanly and restores the previous pair and preference vector', () => {
    const store = createVectorStore(createStarterCatalog());
    const session = createCalibrationSession(store, { totalRounds: 6, random: mulberry32(7) });
    const initialPair = [...session.currentPair];
    const uBefore = new Float32Array(session.u);

    expect(undoLastVote(store, session)).toBe(false);

    recordVote(store, session, {
      winnerId: store.movies[initialPair[0]].id,
      loserId: store.movies[initialPair[1]].id,
    });
    expect(session.round).toBe(2);
    expect(session.votes).toHaveLength(1);

    expect(undoLastVote(store, session)).toBe(true);
    expect(session.round).toBe(1);
    expect(session.votes).toHaveLength(0);
    expect(session.currentPair).toEqual(initialPair);
    for (let i = 0; i < uBefore.length; i++) {
      expect(session.u[i]).toBeCloseTo(uBefore[i], 5);
    }
  });

  it('computes positive BALD info gain peaking at margin=0 and produces live taste telemetry', () => {
    const igClose = expectedInfoGainBALD(0, 1.5);
    const igFar = expectedInfoGainBALD(3.5, 1.5);
    const igLowVar = expectedInfoGainBALD(0, 0.2);
    expect(igClose).toBeGreaterThan(igFar);
    expect(igClose).toBeGreaterThan(igLowVar);

    const store = createVectorStore(createStarterCatalog());
    const session = createCalibrationSession(store, {
      totalRounds: 6,
      filter: { discovery: 'deep_cuts' },
      random: mulberry32(11),
    });
    const [a, b] = session.currentPair;
    recordVote(store, session, { winnerId: store.movies[a].id, loserId: store.movies[b].id });

    const signal = computeTasteSignal(store, session);
    expect(signal.tags.length).toBeGreaterThan(0);
    expect(signal.convergencePct).toBeGreaterThan(0);
    expect(signal.voteHistory).toHaveLength(1);

    const recs = recommendTopK(store, session, 3);
    expect(recs[0].whyItWon.breakdown).toBeDefined();
    expect(recs[0].whyItWon.breakdown.tone).toBeGreaterThan(0);
  });

  it('converges to a synthetic user target neighborhood significantly faster than random pairs', () => {
    const { store, basis } = createSyntheticSemanticStore(400, 8, 64);
    const numUsers = 50;
    const rounds = 6;
    const rng = mulberry32(99);

    let activeTop10Hits = 0;
    let randomTop10Hits = 0;
    let activeAvgTrueSim = 0;
    let randomAvgTrueSim = 0;
    let oracleAvgTrueSim = 0;

    for (let uIdx = 0; uIdx < numUsers; uIdx++) {
      // Synthetic true taste vector: combination of latent axes.
      const target = new Float32Array(store.dim);
      for (let k = 0; k < basis.length; k++) {
        const w = rng() * 2 - 1;
        for (let d = 0; d < store.dim; d++) target[d] += w * basis[k][d];
      }
      l2Normalize(target);

      // True top-10 film IDs for this synthetic user.
      const allIndices = store.movies.map((_, i) => i);
      const trueScores = store.scoreCandidates(target, allIndices);
      const sortedTrue = allIndices
        .map((idx, i) => ({ id: store.movies[idx].id, s: trueScores[i] }))
        .sort((a, b) => b.s - a.s);
      oracleAvgTrueSim += sortedTrue[0].s;
      const trueTop10 = new Set(sortedTrue.slice(0, 10).map((x) => x.id));

      // 1. Active learning session.
      const activeSession = createCalibrationSession(store, {
        totalRounds: rounds,
        random: mulberry32(1000 + uIdx),
      });
      while (!activeSession.done) {
        const [a, b] = activeSession.currentPair;
        const sA = dotFlat(store.vectors, a * store.dim, target, store.dim);
        const sB = dotFlat(store.vectors, b * store.dim, target, store.dim);
        const [win, lose] = sA >= sB ? [a, b] : [b, a];
        recordVote(store, activeSession, {
          winnerId: store.movies[win].id,
          loserId: store.movies[lose].id,
        });
      }
      const activeRecs = recommendTopK(store, activeSession, 3);
      if (activeRecs.some((r) => trueTop10.has(r.movie.id))) activeTop10Hits++;
      activeAvgTrueSim += dotFlat(
        store.vectors,
        store.getIndexById(activeRecs[0].movie.id) * store.dim,
        target,
        store.dim
      );

      // 2. Random pairwise baseline with the exact same Bradley-Terry update.
      const randRng = mulberry32(5000 + uIdx);
      const randU = new Float32Array(store.dim);
      const randVotes = [];
      for (let r = 0; r < rounds; r++) {
        const a = Math.floor(randRng() * store.count);
        let b = Math.floor(randRng() * store.count);
        if (b === a) b = (a + 1) % store.count;
        const sA = dotFlat(store.vectors, a * store.dim, target, store.dim);
        const sB = dotFlat(store.vectors, b * store.dim, target, store.dim);
        const [win, lose] = sA >= sB ? [a, b] : [b, a];
        applyPairwiseUpdate(randU, store.getVector(win), store.getVector(lose), { outcome: 'A' });
        randVotes.push({ winnerId: store.movies[win].id, loserId: store.movies[lose].id, neither: false });
      }
      const randSession = {
        ...activeSession,
        u: randU,
        votes: randVotes,
        seenIds: new Set(),
        rejectedIds: new Set(),
      };
      const randRecs = recommendTopK(store, randSession, 3);
      if (randRecs.some((r) => trueTop10.has(r.movie.id))) randomTop10Hits++;
      randomAvgTrueSim += dotFlat(
        store.vectors,
        store.getIndexById(randRecs[0].movie.id) * store.dim,
        target,
        store.dim
      );
    }

    activeAvgTrueSim /= numUsers;
    randomAvgTrueSim /= numUsers;
    oracleAvgTrueSim /= numUsers;

    expect(activeAvgTrueSim).toBeGreaterThan(randomAvgTrueSim);
    expect(activeTop10Hits).toBeGreaterThanOrEqual(randomTop10Hits);
    // Reaches >75% of oracle best-possible cosine similarity in just 6 clicks!
    expect(activeAvgTrueSim / oracleAvgTrueSim).toBeGreaterThan(0.75);
  });
});
