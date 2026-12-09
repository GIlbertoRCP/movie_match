import { describe, it, expect } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore, l2Normalize } from '../engine/vectorStore.js';
import {
  computeConsensus,
  CONSENSUS_MODES,
  scoreEgalitarian,
  scoreNash,
  scoreWildcard,
} from '../engine/consensus.js';

describe('consensus engine (fairness & Nash Social Welfare)', () => {
  it('heavily penalizes polarizing films under Nash Social Welfare compared to simple mean', () => {
    // Polarizing film: Player A loves it (0.95), Player B hates it (0.10) -> mean 0.525
    const polarizing = [0.95, 0.1];
    // Balanced film: both like it moderately (0.60, 0.60) -> mean 0.60, or even (0.52, 0.52) -> mean 0.52 < 0.525
    const balancedLowerMean = [0.52, 0.52];

    const meanPolarizing = (polarizing[0] + polarizing[1]) / 2;
    const meanBalanced = (balancedLowerMean[0] + balancedLowerMean[1]) / 2;
    expect(meanPolarizing).toBeGreaterThan(meanBalanced);

    // Yet Nash Social Welfare strongly prefers the balanced film!
    expect(scoreNash(balancedLowerMean)).toBeGreaterThan(scoreNash(polarizing));
    expect(scoreEgalitarian(balancedLowerMean)).toBeGreaterThan(scoreEgalitarian(polarizing));
    // While Wildcard rewards the high peak!
    expect(scoreWildcard(polarizing)).toBeGreaterThan(scoreWildcard(balancedLowerMean));
  });

  it('selects fair compromise movies for opposing player vectors and switches modes cleanly', () => {
    const dim = 4;
    const movies = [
      { id: 1, title: 'Pure Action', genres: ['Action'], keywords: [], voteAverage: 7.5, voteCount: 5000, posterPath: '/1.jpg', providers: { flatrate: [], free: [], rent: [], buy: [] } },
      { id: 2, title: 'Pure Romance', genres: ['Romance'], keywords: [], voteAverage: 7.5, voteCount: 5000, posterPath: '/2.jpg', providers: { flatrate: [], free: [], rent: [], buy: [] } },
      { id: 3, title: 'Action Romance Compromise', genres: ['Action', 'Romance'], keywords: [], voteAverage: 7.5, voteCount: 5000, posterPath: '/3.jpg', providers: { flatrate: [], free: [], rent: [], buy: [] } },
      { id: 4, title: 'Neither Likes', genres: ['Horror'], keywords: [], voteAverage: 7.5, voteCount: 5000, posterPath: '/4.jpg', providers: { flatrate: [], free: [], rent: [], buy: [] } },
    ];
    const vectors = new Float32Array(movies.length * dim);
    vectors.set(l2Normalize(new Float32Array([1, -0.8, 0, 0])), 0); // Pure Action
    vectors.set(l2Normalize(new Float32Array([-0.8, 1, 0, 0])), 1 * dim); // Pure Romance
    vectors.set(l2Normalize(new Float32Array([0.7, 0.7, 0.1, 0])), 2 * dim); // Compromise
    vectors.set(l2Normalize(new Float32Array([-0.5, -0.5, -0.7, 0])), 3 * dim); // Neither

    const store = createVectorStore({ movies, vectors, dim });
    const players = [
      { id: 'p1', name: 'Alex', u: new Float32Array([1, 0, 0, 0]) },
      { id: 'p2', name: 'Sam', u: new Float32Array([0, 1, 0, 0]) },
    ];
    const candidateIndices = [0, 1, 2, 3];

    const nash = computeConsensus(store, {
      players,
      candidateIndices,
      mode: CONSENSUS_MODES.NASH,
      k: 3,
    });
    expect(nash[0].movie.id).toBe(3); // Compromise wins!
    expect(nash[0].playerScores).toHaveLength(2);

    const egal = computeConsensus(store, {
      players,
      candidateIndices,
      mode: CONSENSUS_MODES.EGALITARIAN,
      k: 3,
    });
    expect(egal[0].movie.id).toBe(3);

    const wild = computeConsensus(store, {
      players,
      candidateIndices,
      mode: CONSENSUS_MODES.WILDCARD,
      k: 3,
    });
    expect([1, 2, 3]).toContain(wild[0].movie.id);
  });

  it('respects union of player seenIds and room excludedIds', () => {
    const store = createVectorStore(createStarterCatalog());
    const candidates = store.filterIndices({});
    const topVec = new Float32Array(store.getVector(0));
    const topId = store.movies[0].id;

    const picks = computeConsensus(store, {
      players: [
        { id: 'p1', name: 'A', u: topVec, seenIds: new Set([topId]) },
        { id: 'p2', name: 'B', u: topVec },
      ],
      candidateIndices: candidates,
      mode: CONSENSUS_MODES.NASH,
      k: 3,
    });
    expect(picks.map((p) => p.movie.id)).not.toContain(topId);
  });
});
