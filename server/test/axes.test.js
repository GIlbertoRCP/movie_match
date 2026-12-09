import { describe, it, expect, beforeAll } from 'vitest';
import { createStarterCatalog } from '../content/starterCatalog.js';
import { createVectorStore } from '../engine/vectorStore.js';
import {
  AXIS_SPECS,
  buildSemanticAxes,
  projectTasteFingerprint,
  applyAxisSteer,
  findDoubleFeature,
} from '../engine/axes.js';
import {
  createCalibrationSession,
  recordVote,
  extendCalibrationSession,
  selectBracketFilms,
  computeTasteSignal,
} from '../engine/preference.js';

describe('semantic axes, taste fingerprint, steering, double feature & bracket', () => {
  let store;

  beforeAll(() => {
    store = createVectorStore(createStarterCatalog());
  });

  it('precomputes 6 normalized semantic axes on the vector store', () => {
    expect(store.axes).toHaveLength(AXIS_SPECS.length);
    for (const axis of store.axes) {
      expect(axis.vector).toBeInstanceOf(Float32Array);
      expect(axis.vector.length).toBe(store.dim);
      let normSq = 0;
      for (let d = 0; d < store.dim; d++) normSq += axis.vector[d] * axis.vector[d];
      expect(normSq).toBeGreaterThan(0.95);
      expect(normSq).toBeLessThan(1.05);
      expect(axis.std).toBeGreaterThan(0);
    }
    const rebuilt = buildSemanticAxes(store);
    expect(rebuilt).toHaveLength(6);
  });

  it('projects a taste vector onto 6 normalized [0..100] axes and shifts predictably under steering', () => {
    const u = new Float32Array(store.dim);
    const neutral = projectTasteFingerprint(u, store.axes);
    expect(neutral).toHaveLength(6);
    for (const entry of neutral) {
      expect(entry.value).toBe(50);
    }

    const applied = applyAxisSteer(u, store.axes, { axisId: 'tone', direction: 1, step: 0.5 });
    expect(applied).toMatchObject({ axisId: 'tone', direction: 1, label: 'Darker' });

    const darker = projectTasteFingerprint(u, store.axes);
    const toneAxis = darker.find((a) => a.id === 'tone');
    expect(toneAxis.value).toBeGreaterThan(55);

    const appliedBack = applyAxisSteer(u, store.axes, { axisId: 'tone', direction: -1, step: 1.0 });
    expect(appliedBack).toMatchObject({ axisId: 'tone', direction: -1, label: 'Lighter' });
    const lighter = projectTasteFingerprint(u, store.axes);
    expect(lighter.find((a) => a.id === 'tone').value).toBeLessThan(toneAxis.value);

    expect(applyAxisSteer(u, store.axes, { axisId: 'nonexistent', direction: 1 })).toBeNull();
  });

  it('finds a complementary double-feature companion that is not the same film or franchise', () => {
    const anchor = store.movies[0];
    const pairing = findDoubleFeature(store, { movieId: anchor.id });
    expect(pairing).toBeTruthy();
    expect(pairing.primary.id).toBe(anchor.id);
    expect(pairing.companion.id).not.toBe(anchor.id);
    expect(pairing.combinedRuntime).toBeGreaterThan(100);
    expect(pairing.pairingReason).toBeTruthy();
  });

  it('supports fuzzy catalog search by title and director', () => {
    const byTitle = store.searchCatalog('parasite', 5);
    expect(byTitle.length).toBeGreaterThan(0);
    expect(byTitle[0].title.toLowerCase()).toContain('parasite');

    const byPrefix = store.searchCatalog('arr', 5);
    expect(byPrefix.some((m) => m.title.toLowerCase().startsWith('arr'))).toBe(true);

    expect(store.searchCatalog('', 5)).toEqual([]);
  });

  it('extends a completed calibration session for additional Laplace-BALD rounds', () => {
    const session = createCalibrationSession(store, { totalRounds: 5, seedMovieId: 496243 });
    expect(session.seedMovieId).toBe(496243);

    while (!session.done) {
      const [a, b] = session.currentPair;
      expect(store.movies[a].id).not.toBe(496243);
      expect(store.movies[b].id).not.toBe(496243);
      recordVote(store, session, { winnerId: store.movies[a].id, loserId: store.movies[b].id });
    }
    expect(session.done).toBe(true);
    expect(session.totalRounds).toBe(5);

    const signal = computeTasteSignal(store, session);
    expect(signal.fingerprint).toHaveLength(6);

    extendCalibrationSession(store, session, 3);
    expect(session.done).toBe(false);
    expect(session.totalRounds).toBe(8);
    expect(session.currentPair).toHaveLength(2);
  });

  it('selects 8 diverse films for Cinema Showdown bracket', () => {
    const bracket = selectBracketFilms(store, { size: 8 });
    expect(bracket.films).toHaveLength(8);
    const uniqueIds = new Set(bracket.films.map((f) => f.id));
    expect(uniqueIds.size).toBe(8);
    expect(bracket.poolSize).toBeGreaterThanOrEqual(8);
  });
});
