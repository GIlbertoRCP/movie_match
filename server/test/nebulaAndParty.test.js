import { describe, it, expect, beforeAll } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore } from '../engine/vectorStore.js';
import { buildNebulaProjection } from '../engine/nebula.js';
import { computeConsensus, computeGroupChemistry } from '../engine/consensus.js';

describe('3D Taste Nebula PCA & Group Chemistry / Spotlight weighting', () => {
  let store;

  beforeAll(() => {
    store = createVectorStore(createStarterCatalog());
  });

  it('projects the full catalog into bounded 3D PCA coordinates with mood cluster centroids', () => {
    const nebula = buildNebulaProjection(store);
    expect(nebula.count).toBe(store.count);
    expect(nebula.points).toHaveLength(store.count);
    expect(nebula.clusters.length).toBeGreaterThanOrEqual(5);

    for (const pt of nebula.points) {
      const [id, title, , x, y, z, clusterIdx] = pt;
      expect(id).toBeGreaterThan(0);
      expect(title).toBeTruthy();
      expect(Number.isFinite(x) && Math.abs(x) <= 1.65).toBe(true);
      expect(Number.isFinite(y) && Math.abs(y) <= 1.65).toBe(true);
      expect(Number.isFinite(z) && Math.abs(z) <= 1.65).toBe(true);
      expect(clusterIdx).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes overlaid player Taste Fingerprints, Cinema Soulmates, and Wildcard', () => {
    const u1 = store.getVector(0);
    const u2 = new Float32Array(u1); // Soulmate with Sam
    const u3 = new Float32Array(store.dim);
    for (let d = 0; d < store.dim; d++) u3[d] = -u1[d]; // Opposite wildcard

    const chem = computeGroupChemistry(store, [
      { id: 'p1', name: 'Sam', u: u1 },
      { id: 'p2', name: 'Maya', u: u2 },
      { id: 'p3', name: 'Alex', u: u3 },
    ]);

    expect(chem.playerFingerprints).toHaveLength(3);
    expect(chem.consensusFingerprint).toHaveLength(6);
    expect(chem.soulmates).toBeTruthy();
    expect(chem.soulmates.names).toEqual(['Sam', 'Maya']);
    expect(chem.soulmates.similarityPct).toBeGreaterThan(85);
    expect(chem.wildcard).toBeTruthy();
    expect(chem.wildcard.name).toBe('Alex');
  });

  it('supports Spotlight 1.6x weighting and finalist Boost Stars in consensus', () => {
    const u1 = store.getVector(0);
    const u2 = store.getVector(10);
    const indices = store.filterIndices({});

    const balanced = computeConsensus(store, {
      players: [
        { id: 'p1', name: 'Sam', u: u1 },
        { id: 'p2', name: 'Maya', u: u2 },
      ],
      candidateIndices: indices,
    });

    const spotlight = computeConsensus(store, {
      players: [
        { id: 'p1', name: 'Sam', u: u1 },
        { id: 'p2', name: 'Maya', u: u2 },
      ],
      candidateIndices: indices,
      spotlightPlayerId: 'p1',
    });

    expect(balanced).toHaveLength(3);
    expect(spotlight).toHaveLength(3);
    // Boost Star should promote a chosen contender reliably
    const boostedId = balanced[2].movie.id;
    const boosted = computeConsensus(store, {
      players: [
        { id: 'p1', name: 'Sam', u: u1 },
        { id: 'p2', name: 'Maya', u: u2 },
      ],
      candidateIndices: indices,
      boostCounts: new Map([[boostedId, 3]]),
    });
    expect(boosted[0].movie.id).toBe(boostedId);
  });
});
